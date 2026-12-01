package com.audiofuse.sessionservice.DTO;

import com.audiofuse.sessionservice.model.ModeratedVersion;
import com.audiofuse.sessionservice.model.ModerationStatus;

import java.time.Instant;
import java.util.UUID;

public record ModerationResponse(UUID versionId, UUID recordingId, ModerationStatus status,
                                 int mutedRanges, Instant requestedAt) {

    public static ModerationResponse from(ModeratedVersion v, UUID recordingId) {
        return new ModerationResponse(v.getId(), recordingId, v.getModerationStatus(),
                v.getFlagsSnapshot() == null ? 0 : v.getFlagsSnapshot().size(), v.getCreatedAt());
    }
}
