package com.audiofuse.sessionservice.DTO;

import com.audiofuse.sessionservice.model.ModeratedVersion;
import com.audiofuse.sessionservice.model.ModerationStatus;
import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.model.RecordingStats;

import java.util.Map;

public record RecordingDetailResponse(RecordingResponse recording, Integer sampleRate, Integer channels,
                                      Map<String, Object> analysisConfig, RecordingStatsResponse stats,
                                      boolean moderatedAvailable, ModerationStatus moderationStatus,
                                      String moderationError) {

    public static RecordingDetailResponse from(Recording r, RecordingStats stats, boolean moderatedAvailable,
                                               ModeratedVersion latest) {
        return new RecordingDetailResponse(RecordingResponse.from(r), r.getSampleRate(), r.getChannels(),
                r.getAnalysisConfig(), stats == null ? null : RecordingStatsResponse.from(stats),
                moderatedAvailable,
                latest == null ? ModerationStatus.NONE : latest.getModerationStatus(),
                latest == null ? null : latest.getError());
    }
}
