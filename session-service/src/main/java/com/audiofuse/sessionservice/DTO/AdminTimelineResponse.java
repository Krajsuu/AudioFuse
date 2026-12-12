package com.audiofuse.sessionservice.DTO;

import java.util.List;
import java.util.Map;

public record AdminTimelineResponse(
        int days,
        String timezone,
        List<String> categories,
        List<Day> timeline
) {
    public record Day(String date, long recordings, double audioHours, long flags,
                      Map<String, Long> flagsByCategory, double mutedS) {
    }
}
