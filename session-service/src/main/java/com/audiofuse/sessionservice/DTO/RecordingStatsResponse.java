package com.audiofuse.sessionservice.DTO;

import com.audiofuse.sessionservice.model.RecordingStats;

import java.time.Instant;
import java.util.Map;

public record RecordingStatsResponse(int wordCount, int segmentCount, int flaggedSegmentCount, int flagCount,
                                     Map<String, Integer> categoryCounts, double mutedS, double processingS,
                                     Double rtf, Instant updatedAt) {

    public static RecordingStatsResponse from(RecordingStats s) {
        return new RecordingStatsResponse(s.getWordCount(), s.getSegmentCount(), s.getFlaggedSegmentCount(),
                s.getFlagCount(), s.getCategoryCounts(), s.getMutedS(), s.getProcessingS(), s.getRtf(),
                s.getUpdatedAt());
    }
}
