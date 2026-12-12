package com.audiofuse.sessionservice.messaging.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.List;
import java.util.Map;

@JsonIgnoreProperties(ignoreUnknown = true)
public record SegmentPayload(
        Integer idx,
        Double startS,
        Double endS,
        String transcript,
        Boolean flagged,
        List<Map<String, Object>> words,   // [{word, start, end}]
        Map<String, Object> scores,        // oceny Bielika dla całego segmentu
        Integer sttMs,
        Integer moderationMs,
        List<FlagPayload> flags
) {}
