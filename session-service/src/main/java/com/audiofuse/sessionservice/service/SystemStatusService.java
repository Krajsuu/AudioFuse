package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.DTO.AdminSystemResponse;
import com.audiofuse.sessionservice.DTO.AdminSystemResponse.AiMetrics;
import com.audiofuse.sessionservice.DTO.AdminSystemResponse.QueueStatus;
import com.audiofuse.sessionservice.DTO.AdminSystemResponse.ServiceStatus;
import com.audiofuse.sessionservice.config.RabbitMQConfig;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.QueueInformation;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.client.ServiceInstance;
import org.springframework.cloud.client.discovery.DiscoveryClient;
import org.springframework.cloud.netflix.eureka.EurekaServiceInstance;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;

@Slf4j
@Service
public class SystemStatusService {
    private static final List<String> EXPECTED_SERVICES =
            List.of("api-gateway", "identity-service", "session-service", "ai-service");
    private static final Duration PROMETHEUS_BACKOFF = Duration.ofMinutes(5);

    private static final List<String> QUEUES = List.of(
            RabbitMQConfig.ANALYSIS_REQUESTS_QUEUE,
            RabbitMQConfig.MODERATION_REQUESTS_QUEUE,
            RabbitMQConfig.ANALYSIS_EVENTS_QUEUE);

    private final DiscoveryClient discovery;
    private final AmqpAdmin amqpAdmin;
    private final RestClient prometheus;
    private final boolean prometheusEnabled;
    private volatile Instant prometheusRetryAt = Instant.MIN;

    public SystemStatusService(DiscoveryClient discovery, AmqpAdmin amqpAdmin,
                               @Value("${admin.prometheus.url:http://prometheus:9090}") String prometheusUrl) {
        this.discovery = discovery;
        this.amqpAdmin = amqpAdmin;
        this.prometheusEnabled = prometheusUrl != null && !prometheusUrl.isBlank();
        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(Duration.ofSeconds(1));
        rf.setReadTimeout(Duration.ofSeconds(2));
        this.prometheus = RestClient.builder().baseUrl(prometheusEnabled ? prometheusUrl : "http://localhost").requestFactory(rf).build();
    }

    public AdminSystemResponse status() {
        List<QueueStatus> queues = queues();
        boolean rabbitAvailable = queues.stream().anyMatch(q -> q.messages() != null);
        return new AdminSystemResponse(Instant.now(), services(), rabbitAvailable, queues, aiMetrics());
    }

    private List<ServiceStatus> services() {
        TreeSet<String> names = new TreeSet<>(EXPECTED_SERVICES);
        List<ServiceStatus> result = new ArrayList<>();
        try {
            discovery.getServices().forEach(s -> names.add(s.toLowerCase(Locale.ROOT)));
        } catch (RuntimeException e) {
            log.warn("Eureka niedostępna: {}", e.getMessage());
        }
        for (String name : names) {
            int instances = 0, up = 0;
            try {
                List<ServiceInstance> list = discovery.getInstances(name);
                instances = list.size();
                up = (int) list.stream().filter(SystemStatusService::isUp).count();
            } catch (RuntimeException e) {
                log.debug("Brak instancji {}: {}", name, e.getMessage());
            }
            String status = up > 0 ? "UP" : (instances > 0 ? "DEGRADED" : "DOWN");
            result.add(new ServiceStatus(name, status, instances, up));
        }
        return result;
    }

    private static boolean isUp(ServiceInstance i) {
        if (i instanceof EurekaServiceInstance e) {
            return e.getInstanceInfo().getStatus() == com.netflix.appinfo.InstanceInfo.InstanceStatus.UP;
        }
        return true;
    }

    private List<QueueStatus> queues() {
        List<QueueStatus> result = new ArrayList<>();
        boolean reachable = true;
        for (String q : QUEUES) {
            for (String name : List.of(q, q + RabbitMQConfig.DLQ_SUFFIX)) {
                boolean dlq = name.endsWith(RabbitMQConfig.DLQ_SUFFIX);
                QueueInformation info = null;
                if (reachable) {
                    try {
                        info = amqpAdmin.getQueueInfo(name);
                    } catch (RuntimeException e) {
                        log.warn("RabbitMQ niedostępny: {}", e.getMessage());
                        reachable = false;
                    }
                }
                result.add(info == null
                        ? new QueueStatus(name, dlq, null, null)
                        : new QueueStatus(name, dlq, (long) info.getMessageCount(), info.getConsumerCount()));
            }
        }
        return result;
    }

    private AiMetrics aiMetrics() {
        if (!prometheusEnabled || Instant.now().isBefore(prometheusRetryAt)) return unavailable();
        try {
            if (query("vector(1)") == null) throw new IllegalStateException("pusta odpowiedź");
        } catch (RuntimeException e) {
            log.info("Prometheus niedostępny, kolejna próba za {} min: {}", PROMETHEUS_BACKOFF.toMinutes(), e.getMessage());
            prometheusRetryAt = Instant.now().plus(PROMETHEUS_BACKOFF);
            return unavailable();
        }
        return new AiMetrics(
                true,
                safeQuery("histogram_quantile(0.5, sum(rate(stt_seconds_bucket[24h])) by (le))"),
                safeQuery("histogram_quantile(0.95, sum(rate(stt_seconds_bucket[24h])) by (le))"),
                safeQuery("histogram_quantile(0.95, sum(rate(moderation_seconds_bucket[24h])) by (le))"),
                safeQuery("histogram_quantile(0.5, sum(rate(segment_realtime_factor_bucket[24h])) by (le))"),
                safeQuery("sum(active_sessions)"),
                safeQuery("sum(increase(segments_total[24h]))"),
                safeQuery("sum(increase(stream_errors_total[24h]))"));
    }

    private static AiMetrics unavailable() {
        return new AiMetrics(false, null, null, null, null, null, null, null);
    }

    private Double safeQuery(String promql) {
        try {
            return query(promql);
        } catch (RuntimeException e) {
            log.debug("Zapytanie Prometheusa nieudane ({}): {}", promql, e.getMessage());
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    private Double query(String promql) {
        Map<String, Object> body = prometheus.get()
                .uri(u -> u.path("/api/v1/query").queryParam("query", "{q}").build(promql))
                .retrieve()
                .body(Map.class);
        if (body == null || !"success".equals(body.get("status"))) return null;
        Map<String, Object> data = (Map<String, Object>) body.get("data");
        List<Map<String, Object>> result = data == null ? null : (List<Map<String, Object>>) data.get("result");
        if (result == null || result.isEmpty()) return null;
        List<Object> value = (List<Object>) result.getFirst().get("value");
        if (value == null || value.size() < 2) return null;
        try {
            double v = Double.parseDouble(String.valueOf(value.get(1)));
            return Double.isFinite(v) ? v : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
