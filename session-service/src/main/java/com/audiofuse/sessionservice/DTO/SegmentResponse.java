package com.audiofuse.sessionservice.DTO;

import com.audiofuse.sessionservice.model.Segment;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public record SegmentResponse(UUID id, int idx, double startS, double endS, String transcript, boolean flagged,
                              List<Map<String, Object>> words, Map<String, Object> scores,
                              int sttMs, Integer moderationMs, List<FlagResponse> flags) {

    public static SegmentResponse from(Segment s, List<FlagResponse> flags) {
        return new SegmentResponse(s.getId(), s.getIdx(), s.getStartS(), s.getEndS(), s.getTranscript(),
                Boolean.TRUE.equals(s.getFlagged()), s.getWords(), s.getScores(), s.getSttMs(),
                s.getModerationMs(), flags);
    }
}
