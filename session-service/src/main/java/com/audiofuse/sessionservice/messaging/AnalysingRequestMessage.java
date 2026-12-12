package com.audiofuse.sessionservice.messaging;

import java.util.UUID;

public record AnalysingRequestMessage(UUID recordingId, UUID userId, String bucket, String objectKey) {
}
