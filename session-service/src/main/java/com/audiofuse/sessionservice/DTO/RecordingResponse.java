package com.audiofuse.sessionservice.DTO;

import com.audiofuse.sessionservice.model.Recording;

import java.time.Instant;
import java.util.UUID;

public record RecordingResponse(UUID id, String originalName, String contentType, Long sizeBytes, String source,
                                String status, double progress, Double durationS,
                                Instant createdAt, Instant analyzedAt, String errorMessage,
                                String streamUrl, boolean hasAudio) {

    public static RecordingResponse from(Recording r) {
        return new RecordingResponse(
                r.getId(),
                r.getOriginalName(),
                r.getContentType(),
                r.getSizeBytes(),
                r.getSource().name(),
                r.getStatus().name(),
                r.getProgress(),
                r.getDurationS(),
                r.getCreatedAt(),
                r.getAnalyzedAt(),
                r.getErrorMessage(),
                r.getStreamUrl(),
                r.getObjectKeyOriginal() != null
        );
    }
}
