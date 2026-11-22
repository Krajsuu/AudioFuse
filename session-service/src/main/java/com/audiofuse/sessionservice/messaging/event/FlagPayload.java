package com.audiofuse.sessionservice.messaging.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record FlagPayload(
        Double startS,
        Double endS,
        String text,
        String category,
        Double score,
        String source,
        String action
) {}
