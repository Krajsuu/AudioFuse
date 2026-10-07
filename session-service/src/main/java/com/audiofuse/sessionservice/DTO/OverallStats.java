package com.audiofuse.sessionservice.DTO;

public record OverallStats(long total, long censored, double avgLatencyMs) {
}
