package com.audiofuse.sessionservice.DTO;

import java.util.Map;

public record AdminStatsResponse(
        long numberOfSessions,
        double percentCensored,
        double avgLatencyMs,
        Map<String, Long> categories
) {
}
