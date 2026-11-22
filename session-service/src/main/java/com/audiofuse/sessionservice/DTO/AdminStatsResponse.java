package com.audiofuse.sessionservice.DTO;

import java.util.Map;

public record AdminStatsResponse(
        long recordings,
        Map<String, Long> recordingsByStatus,
        double totalDurationS,
        double avgRtf,
        long recordingsWithMutes,
        double percentWithMutes,     // względem nagrań w statusie DONE
        Map<String, Long> activeFlagsByCategory
) {
}
