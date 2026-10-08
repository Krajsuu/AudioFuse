package com.audiofuse.gateway.DTO;

import java.time.Instant;
import java.util.List;

public record CreateSessionRequest(String userId, Instant startedAt, int durationSeconds,
                                   boolean wasCensored, int censoredSegmentCount, int avgLatencyMs,
                                   List<String> flaggedCategories) {}
