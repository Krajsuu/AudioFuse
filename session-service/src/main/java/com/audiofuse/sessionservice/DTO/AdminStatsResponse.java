package com.audiofuse.sessionservice.DTO;

import java.util.List;
import java.util.Map;

public record AdminStatsResponse(
        long recordings,
        Map<String, Long> recordingsByStatus,
        Map<String, Long> recordingsBySource,
        double totalDurationS,
        double avgRtf,
        long recordingsWithMutes,
        double percentWithMutes,     // względem nagrań w statusie DONE
        double totalMutedS,
        long moderatedFiles,
        long moderatedRecordings,
        Map<String, Long> activeFlagsByCategory,
        FlagReview flagReview
) {
    public record FlagReview(long total, long active, long dismissed, double dismissedRate,
                             List<CategoryReview> byCategory) {
    }

    public record CategoryReview(String category, long total, long active, long dismissed, double dismissedRate) {
    }
}
