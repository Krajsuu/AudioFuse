package com.audiofuse.sessionservice.DTO;

import java.time.Instant;
import java.util.List;

public record AdminSystemResponse(
        Instant checkedAt,
        List<ServiceStatus> services,
        boolean rabbitAvailable,
        List<QueueStatus> queues,
        AiMetrics ai
) {
    public record ServiceStatus(String name, String status, int instances, int up) {
    }

    public record QueueStatus(String name, boolean deadLetter, Long messages, Integer consumers) {
    }

    public record AiMetrics(boolean available, Double sttP50S, Double sttP95S, Double moderationP95S,
                            Double rtfP50, Double activeSessions, Double segmentsLast24h, Double errorsLast24h) {
    }
}
