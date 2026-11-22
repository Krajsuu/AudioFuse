package com.audiofuse.sessionservice.DTO;

import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.model.RecordingStats;

import java.util.Map;

public record RecordingDetailResponse(RecordingResponse recording, Integer sampleRate, Integer channels,
                                      Map<String, Object> analysisConfig, RecordingStatsResponse stats,
                                      boolean moderatedAvailable) {

    public static RecordingDetailResponse from(Recording r, RecordingStats stats, boolean moderatedAvailable) {
        return new RecordingDetailResponse(RecordingResponse.from(r), r.getSampleRate(), r.getChannels(),
                r.getAnalysisConfig(), stats == null ? null : RecordingStatsResponse.from(stats),
                moderatedAvailable);
    }
}
