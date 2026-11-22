package com.audiofuse.sessionservice.DTO;

import com.audiofuse.sessionservice.model.Flag;

import java.time.Instant;
import java.util.UUID;

public record FlagResponse(UUID id, UUID segmentId, double startS, double endS, String text, String category,
                           Double score, String source, String action, String status, Instant dismissedAt) {

    public static FlagResponse from(Flag f) {
        return new FlagResponse(f.getId(), f.getSegment().getId(), f.getStartS(), f.getEndS(), f.getText(),
                f.getCategory(), f.getScore(), f.getSource().name(), f.getAction().name(), f.getStatus().name(),
                f.getDismissedAt());
    }
}
