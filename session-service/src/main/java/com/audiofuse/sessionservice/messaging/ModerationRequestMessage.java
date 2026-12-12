package com.audiofuse.sessionservice.messaging;

import java.util.List;
import java.util.UUID;

public record ModerationRequestMessage(
        UUID recordingId,
        UUID versionId,
        String sourceBucket,
        String sourceObjectKey,
        String targetBucket,
        String targetObjectKey,
        List<MuteRange> ranges) {
    public record MuteRange(double startS, double endS){}
}
