package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.model.*;
import com.audiofuse.sessionservice.repository.FlagRepository;
import com.audiofuse.sessionservice.repository.RecordingStatsRepository;
import com.audiofuse.sessionservice.repository.SegmentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
public class StatsService {
    private final SegmentRepository segments;
    private final FlagRepository flags;
    private final RecordingStatsRepository stats;

    @Transactional
    public RecordingStats recompute(Recording r, Double processingS) {
        List<Segment> segs = segments.findByRecordingIdOrderByIdxAsc(r.getId());
        List<Flag> active = flags.findByRecordingIdOrderByStartSAsc(r.getId()).stream()
                .filter(f -> f.getStatus() == FlagStatus.ACTIVE)
                .toList();

        Map<String, Integer> byCategory = new TreeMap<>();
        active.forEach(f -> byCategory.merge(f.getCategory(), 1, Integer::sum));
        long flaggedSegments = active.stream().map(f -> f.getSegment().getId()).distinct().count();

        RecordingStats st = stats.findByRecordingId(r.getId()).orElseGet(RecordingStats::new);
        double proc = processingS != null ? processingS : (st.getProcessingS() == null ? 0.0 : st.getProcessingS());

        st.setRecording(r);
        st.setSegmentCount(segs.size());
        st.setWordCount(segs.stream().mapToInt(s -> s.getWords() == null ? 0 : s.getWords().size()).sum());
        st.setFlaggedSegmentCount((int) flaggedSegments);
        st.setFlagCount(active.size());
        st.setCategoryCounts(byCategory);
        st.setMutedS(mutedSeconds(active));
        st.setProcessingS(proc);
        st.setRtf(r.getDurationS() != null && r.getDurationS() > 0 && proc > 0 ? proc / r.getDurationS() : null);
        return stats.save(st);
    }

    static double mutedSeconds(Collection<Flag> active) {
        List<double[]> spans = active.stream()
                .filter(f -> f.getAction() == FlagAction.MUTE)
                .map(f -> new double[]{f.getStartS(), f.getEndS()})
                .sorted(Comparator.comparingDouble(a -> a[0]))
                .toList();
        double total = 0, curStart = 0, curEnd = -1;
        for (double[] s : spans) {
            if (s[0] > curEnd) {
                if (curEnd > curStart) total += curEnd - curStart;
                curStart = s[0];
                curEnd = s[1];
            } else {
                curEnd = Math.max(curEnd, s[1]);
            }
        }
        if (curEnd > curStart) total += curEnd - curStart;
        return total;
    }
}
