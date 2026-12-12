package com.audiofuse.sessionservice.messaging.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.Map;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record AnalysisEvent(
        String type,                 // STARTED, SEGMENT, PROGRESS, COMPLETED, FAILED, MODERATED, MODERATION_FAILED
        UUID recordingId,
        Double durationS, Integer sampleRate, Integer channels,   // STARTED
        Map<String, Object> analysisConfig,                       // STARTED
        SegmentPayload segment,                                   // SEGMENT
        Double progress,                                          // PROGRESS
        Double processingS,                                       // COMPLETED
        String error,                                             // FAILED
        UUID versionId, String objectKey, Long sizeBytes          // MODERATED, MODERATION_FAILED
) {}
