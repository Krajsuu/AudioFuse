package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.messaging.event.AnalysisEvent;
import com.audiofuse.sessionservice.messaging.event.FlagPayload;
import com.audiofuse.sessionservice.messaging.event.SegmentPayload;
import com.audiofuse.sessionservice.model.*;
import com.audiofuse.sessionservice.repository.FlagRepository;
import com.audiofuse.sessionservice.repository.ModeratedVersionRepository;
import com.audiofuse.sessionservice.repository.RecordingRepository;
import com.audiofuse.sessionservice.repository.RecordingStatsRepository;
import com.audiofuse.sessionservice.repository.SegmentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AnalysisResultService {
    private final RecordingRepository recordings;
    private final SegmentRepository segments;
    private final FlagRepository flags;
    private final RecordingStatsRepository stats;
    private final StatsService statsService;
    private final ModeratedVersionRepository moderatedVersions;

    @Transactional
    public void started(AnalysisEvent e) {
        if (find(e.recordingId()).isEmpty()) return;
        flags.deleteByRecordingId(e.recordingId());
        segments.deleteByRecordingId(e.recordingId());
        stats.deleteByRecordingId(e.recordingId());

        Recording r = recordings.findById(e.recordingId()).orElseThrow();
        r.setStatus(RecordingStatus.PROCESSING);
        r.setProgress(0.0);
        r.setErrorMessage(null);
        r.setDurationS(e.durationS());
        r.setSampleRate(e.sampleRate());
        r.setChannels(e.channels());
        r.setAnalysisConfig(e.analysisConfig());
    }

    @Transactional
    public void segment(UUID recordingId, SegmentPayload p) {
        if (p == null || p.idx() == null) return;
        Optional<Recording> rec = find(recordingId);
        if (rec.isEmpty() || segments.existsByRecordingIdAndIdx(recordingId, p.idx())) return;

        Segment s = new Segment();
        s.setRecording(rec.get());
        s.setIdx(p.idx());
        s.setStartS(p.startS());
        s.setEndS(p.endS());
        s.setTranscript(p.transcript() == null ? "" : p.transcript());
        s.setFlagged(Boolean.TRUE.equals(p.flagged()));
        s.setWords(p.words() == null ? List.of() : p.words());
        s.setScores(p.scores() == null ? Map.of() : p.scores());
        s.setSttMs(p.sttMs() == null ? 0 : p.sttMs());
        s.setModerationMs(p.moderationMs());
        s = segments.save(s);

        if (p.flags() == null) return;
        for (FlagPayload fp : p.flags()) {
            Flag f = new Flag();
            f.setRecording(rec.get());
            f.setSegment(s);
            f.setStartS(fp.startS());
            f.setEndS(fp.endS());
            f.setText(truncate(fp.text(), 1000));
            f.setCategory(fp.category());
            f.setScore(fp.score());
            f.setSource(parse(FlagSource.class, fp.source(), FlagSource.BIELIK));
            f.setAction(parse(FlagAction.class, fp.action(), FlagAction.FLAG_ONLY));
            flags.save(f);
        }
    }

    @Transactional
    public void progress(UUID recordingId, Double progress) {
        if (progress != null) recordings.updateProgress(recordingId, progress);
    }

    @Transactional
    public void completed(UUID recordingId, Double processingS, Double durationS) {
        Optional<Recording> rec = find(recordingId);
        if (rec.isEmpty()) return;
        Recording r = rec.get();
        if (durationS != null) r.setDurationS(durationS);
        statsService.recompute(r, processingS == null ? 0.0 : processingS);
        r.setStatus(RecordingStatus.DONE);
        r.setProgress(1.0);
        r.setAnalyzedAt(Instant.now());
    }

    @Transactional
    public void failed(UUID recordingId, String error) {
        find(recordingId).ifPresent(r -> {
            r.setStatus(RecordingStatus.FAILED);
            r.setErrorMessage(truncate(error, 2000));
        });
    }

    @Transactional
    public void moderated(UUID versionId, String objectKey, Long sizeBytes) {
        findVersion(versionId).ifPresent(v -> {
            v.setObjectKey(objectKey);
            v.setSizeBytes(sizeBytes);
            v.setModerationStatus(ModerationStatus.DONE);
            v.setError(null);
        });
    }

    @Transactional
    public void moderationFailed(UUID versionId, String error) {
        findVersion(versionId).ifPresent(v -> {
            v.setModerationStatus(ModerationStatus.FAILED);
            v.setError(truncate(error, 2000));
        });
    }

    private Optional<ModeratedVersion> findVersion(UUID versionId) {
        if (versionId == null) {
            log.warn("Zdarzenie moderacji bez versionId");
            return Optional.empty();
        }
        Optional<ModeratedVersion> v = moderatedVersions.findById(versionId);
        if (v.isEmpty()) log.warn("Zdarzenie dla nieistniejącej wersji moderowanej {} (usunięta?)", versionId);
        return v;
    }

    private Optional<Recording> find(UUID id) {
        Optional<Recording> r = recordings.findById(id);
        if (r.isEmpty()) log.warn("Zdarzenie dla nieistniejącego nagrania {} (usunięte?)", id);
        return r;
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value, E fallback) {
        if (value != null) {
            try {
                return Enum.valueOf(type, value.trim().toUpperCase());
            } catch (IllegalArgumentException ignored) {
            }
        }
        log.warn("Nieznana wartość {}: {}, użyto {}", type.getSimpleName(), value, fallback);
        return fallback;
    }

    private static String truncate(String s, int max) {
        return s == null ? null : (s.length() > max ? s.substring(0, max) : s);
    }
}
