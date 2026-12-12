package com.audiofuse.sessionservice.DTO;

import java.util.List;

public record AdminDistributionsResponse(
        List<ProcessingPoint> processing,
        List<Bin> rtfHistogram,
        List<CategoryScores> scoreHistograms
) {
    public record ProcessingPoint(double durationS, double processingS, Double rtf) {
    }

    public record Bin(double from, double to, long count) {
    }

    public record CategoryScores(String category, long total, List<Bin> bins) {
    }
}
