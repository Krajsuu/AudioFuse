package com.audiofuse.sessionservice.DTO;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SessionItem(UUID id, Instant startedAt, int durationSeconds, boolean wasCensored,
                          int censoredSegmentCount, int avgLatencyMs, List<String> flaggedCategories) {}

