package com.audiofuse.sessionservice.messaging;

import com.audiofuse.sessionservice.config.RabbitMQConfig;
import com.audiofuse.sessionservice.messaging.event.AnalysisEvent;
import com.audiofuse.sessionservice.service.AnalysisResultService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class AnalysisEventListener {
    private final AnalysisResultService results;

    @RabbitListener(queues = RabbitMQConfig.ANALYSIS_EVENTS_QUEUE)
    public void onEvent(AnalysisEvent event) {
        if (event.recordingId() == null || event.type() == null) {
            log.warn("Odrzucono niepełne zdarzenie: {}", event);
            return;
        }
        switch (event.type()) {
            case "STARTED"   -> results.started(event);
            case "SEGMENT"   -> results.segment(event.recordingId(), event.segment());
            case "PROGRESS"  -> results.progress(event.recordingId(), event.progress());
            case "COMPLETED" -> results.completed(event.recordingId(), event.processingS(), event.durationS());
            case "FAILED"    -> results.failed(event.recordingId(), event.error());
            case "MODERATED" -> results.moderated(event.versionId(), event.objectKey(), event.sizeBytes());
            case "MODERATION_FAILED" -> results.moderationFailed(event.versionId(), event.error());
            default -> log.warn("Nieznany typ zdarzenia: {}", event.type());
        }
    }
}
