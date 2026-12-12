package com.audiofuse.gateway.websocket;

import com.audiofuse.grpc.audio.AudioResponse;
import com.audiofuse.grpc.audio.AudioStreamServiceGrpc;
import com.audiofuse.grpc.audio.Flag;
import com.audiofuse.grpc.audio.LiveSourceRequest;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.grpc.Status;
import io.grpc.stub.ClientCallStreamObserver;
import io.grpc.stub.ClientResponseObserver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.client.loadbalancer.reactive.ReactorLoadBalancerExchangeFilterFunction;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.socket.CloseStatus;
import org.springframework.web.reactive.socket.WebSocketHandler;
import org.springframework.web.reactive.socket.WebSocketMessage;
import org.springframework.web.reactive.socket.WebSocketSession;
import org.springframework.web.util.UriComponentsBuilder;
import reactor.core.publisher.Mono;
import reactor.core.publisher.Sinks;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@Component
public class LiveWebSocketHandler implements WebSocketHandler {
    private static final Logger log = LoggerFactory.getLogger(LiveWebSocketHandler.class);
    private static final String SESSION_SERVICE = "http://SESSION-SERVICE";

    private final AudioStreamServiceGrpc.AudioStreamServiceStub audioStub;
    private final WebClient sessionClient;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<String, String> activeByUser = new ConcurrentHashMap<>();

    public LiveWebSocketHandler(AudioStreamServiceGrpc.AudioStreamServiceStub audioStub,
                                ReactorLoadBalancerExchangeFilterFunction loadBalancer) {
        this.audioStub = audioStub;
        this.sessionClient = WebClient.builder().baseUrl(SESSION_SERVICE).filter(loadBalancer).build();
    }

    record Created(String id) {}

    @Override
    public Mono<Void> handle(WebSocketSession session) {
        String userId = session.getHandshakeInfo().getHeaders().getFirst("X-User-Id");
        String url = UriComponentsBuilder.fromUri(session.getHandshakeInfo().getUri())
                .build().getQueryParams().getFirst("url");
        url = url == null ? "" : java.net.URLDecoder.decode(url, java.nio.charset.StandardCharsets.UTF_8).trim();

        Out out = new Out(session);
        if (userId == null || userId.isBlank()) {
            return session.close(CloseStatus.POLICY_VIOLATION.withReason("Brak uwierzytelnienia"));
        }
        if (url.isEmpty()) {
            out.status("error", Map.of("error", "Podaj adres strumienia"));
            out.complete();
            return session.send(out.flux()).then(session.close());
        }
        if (activeByUser.putIfAbsent(userId, session.getId()) != null) {
            out.status("error", Map.of("error", "Masz już aktywną sesję na żywo (inna karta?). Zatrzymaj ją i spróbuj ponownie."));
            out.complete();
            return session.send(out.flux()).then(session.close());
        }

        final String streamUrl = url;
        AtomicReference<String> recordingId = new AtomicReference<>();
        AtomicReference<ClientCallStreamObserver<?>> call = new AtomicReference<>();
        AtomicReference<String> endError = new AtomicReference<>();
        AtomicBoolean stopping = new AtomicBoolean(false);

        Runnable stop = () -> {
            if (stopping.compareAndSet(false, true)) {
                ClientCallStreamObserver<?> c = call.get();
                if (c != null) c.cancel("Klient zakończył sesję", null);
                else out.complete();
            }
        };

        out.status("connecting", Map.of("url", streamUrl));

        Mono<Void> start = sessionClient.post().uri("/internal/live")
                .bodyValue(Map.of("userId", userId, "streamUrl", streamUrl))
                .retrieve()
                .bodyToMono(Created.class)
                .timeout(Duration.ofSeconds(10))
                .doOnNext(created -> {
                    recordingId.set(created.id());
                    if (stopping.get()) {
                        out.complete();
                        return;
                    }
                    out.status("connecting", Map.of("recordingId", created.id(), "url", streamUrl));
                    LiveSourceRequest request = LiveSourceRequest.newBuilder()
                            .setSessionId(created.id())
                            .setUrl(streamUrl)
                            .setMaxSeconds(0)
                            .build();
                    audioStub.processLiveSource(request, new ClientResponseObserver<LiveSourceRequest, AudioResponse>() {
                        private boolean first = true;

                        @Override
                        public void beforeStart(ClientCallStreamObserver<LiveSourceRequest> requestStream) {
                            call.set(requestStream);
                            if (stopping.get()) requestStream.cancel("Klient zakończył sesję", null);
                        }

                        @Override
                        public void onNext(AudioResponse r) {
                            if (first) {
                                first = false;
                                out.status("live", Map.of());
                            }
                            out.json(segmentJson(r));
                            byte[] pcm = r.getProcessedChunk().toByteArray();
                            if (pcm.length > 0) out.binary(pcm);
                        }

                        @Override
                        public void onError(Throwable t) {
                            Status st = Status.fromThrowable(t);
                            if (st.getCode() == Status.Code.CANCELLED && stopping.get()) {
                                out.status("ended", Map.of("reason", "Zatrzymano"));
                            } else {
                                String msg = errorMessage(st);
                                endError.set(msg);
                                log.warn("[live] {} {}: {}", created.id(), st.getCode(), st.getDescription());
                                out.status("error", Map.of("error", msg, "code", st.getCode().name()));
                            }
                            out.complete();
                        }

                        @Override
                        public void onCompleted() {
                            out.status("ended", Map.of("reason", "Strumień zakończył się albo minął limit czasu sesji"));
                            out.complete();
                        }
                    });
                })
                .onErrorResume(e -> {
                    log.error("[live] nie udało się utworzyć wpisu sesji: {}", e.toString());
                    out.status("error", Map.of("error", "Nie udało się rozpocząć sesji (session-service niedostępny)"));
                    out.complete();
                    return Mono.empty();
                })
                .then();

        Mono<Void> inbound = session.receive()
                .doOnNext(m -> {
                    if (m.getType() == WebSocketMessage.Type.TEXT && "STOP".equalsIgnoreCase(m.getPayloadAsText().trim())) {
                        stop.run();
                    }
                })
                .then()
                .doFinally(s -> stop.run());

        Mono<Void> outbound = session.send(out.flux()).then(session.close());

        return Mono.when(start, inbound, outbound)
                .doFinally(signal -> {
                    stop.run();
                    activeByUser.remove(userId, session.getId());
                    String id = recordingId.get();
                    if (id != null) finish(id, endError.get());
                });
    }

    private void finish(String id, String error) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", error);
        sessionClient.post().uri("/internal/live/{id}/finish", id)
                .bodyValue(body)
                .retrieve()
                .toBodilessEntity()
                .delaySubscription(Duration.ofSeconds(3))
                .timeout(Duration.ofSeconds(10))
                .subscribe(ok -> { }, e -> log.warn("[live] finish {} nieudany: {}", id, e.toString()));
    }

    private static String errorMessage(Status st) {
        String d = st.getDescription() == null ? "" : st.getDescription();
        return switch (st.getCode()) {
            case INVALID_ARGUMENT -> d.isEmpty() ? "Niedozwolony adres strumienia" : d;
            case RESOURCE_EXHAUSTED -> d.isEmpty() ? "Serwer obsługuje już maksymalną liczbę sesji na żywo" : d;
            case UNAVAILABLE -> d.isEmpty() || d.startsWith("io exception") || d.startsWith("Connection refused")
                    ? "Usługa AI jest niedostępna albo strumień nie odpowiada" : d;
            case DEADLINE_EXCEEDED -> "Przekroczono czas sesji";
            default -> d.isEmpty() ? "Błąd przetwarzania (" + st.getCode() + ")" : d;
        };
    }

    private static Map<String, Object> segmentJson(AudioResponse r) {
        List<Map<String, Object>> flags = r.getFlagsList().stream().map(LiveWebSocketHandler::flagJson).toList();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("status", "live");
        m.put("transcript", r.getTranscript());
        m.put("flags", flags);
        m.put("wasCensored", r.getWasCensored());
        m.put("segmentStart", r.getSegmentStartS());
        m.put("segmentEnd", r.getSegmentEndS());
        m.put("latencyMs", r.getLatencyMs());
        m.put("audioBytes", r.getProcessedChunk().size());
        m.put("sampleRate", r.getSampleRate() > 0 ? r.getSampleRate() : 16000);
        m.put("channels", r.getChannels() > 0 ? r.getChannels() : 1);
        return m;
    }

    private static Map<String, Object> flagJson(Flag f) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("startS", f.getStartS());
        m.put("endS", f.getEndS());
        m.put("text", f.getText());
        m.put("category", f.getCategory());
        m.put("score", f.getScore());
        m.put("action", f.getAction());
        return m;
    }

    private final class Out {
        private final WebSocketSession session;
        private final Sinks.Many<WebSocketMessage> sink = Sinks.many().unicast().onBackpressureBuffer();
        private boolean done;

        Out(WebSocketSession session) {
            this.session = session;
        }

        synchronized void binary(byte[] bytes) {
            if (!done) sink.tryEmitNext(session.binaryMessage(f -> f.wrap(bytes)));
        }

        synchronized void json(Map<String, Object> payload) {
            if (done) return;
            try {
                sink.tryEmitNext(session.textMessage(objectMapper.writeValueAsString(payload)));
            } catch (JsonProcessingException e) {
                log.error("[live] JSON: {}", e.getMessage());
            }
        }

        void status(String status, Map<String, Object> extra) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("status", status);
            m.putAll(extra);
            json(m);
        }

        synchronized void complete() {
            if (!done) {
                done = true;
                sink.tryEmitComplete();
            }
        }

        reactor.core.publisher.Flux<WebSocketMessage> flux() {
            return sink.asFlux();
        }
    }
}
