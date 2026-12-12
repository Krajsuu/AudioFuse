package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.model.RecordingStatus;
import com.audiofuse.sessionservice.model.Source;
import com.audiofuse.sessionservice.repository.FlagRepository;
import com.audiofuse.sessionservice.repository.RecordingRepository;
import com.audiofuse.sessionservice.repository.RecordingStatsRepository;
import com.audiofuse.sessionservice.repository.SegmentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class LiveSessionService {
    private final RecordingRepository recordings;
    private final SegmentRepository segments;
    private final FlagRepository flags;
    private final RecordingStatsRepository stats;
    private final StatsService statsService;

    @Transactional
    public Recording create(UUID userId, String streamUrl) {
        if (userId == null || streamUrl == null || streamUrl.isBlank() || streamUrl.length() > 2048) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nieprawidłowe dane sesji na żywo");
        }
        Recording r = new Recording();
        r.setUserID(userId);
        r.setOriginalName("Na żywo · " + hostOf(streamUrl));
        r.setContentType("audio/L16");
        r.setSizeBytes(0L);
        r.setSampleRate(16000);
        r.setChannels(1);
        r.setSource(Source.LIVE);
        r.setStatus(RecordingStatus.PROCESSING);
        r.setStreamUrl(streamUrl.trim());
        return recordings.save(r);
    }

    @Transactional
    public void finish(UUID id, String error) {
        Recording r = requireLive(id);
        if (r.getStatus() != RecordingStatus.PROCESSING) return;
        if (r.getDurationS() == null && r.getAnalysisConfig() == null && segments.findByRecordingIdOrderByIdxAsc(id).isEmpty()) {
            discard(r);
            return;
        }
        statsService.recompute(r, null);
        r.setStatus(RecordingStatus.DONE);
        r.setProgress(1.0);
        r.setAnalyzedAt(Instant.now());
        if (error != null && !error.isBlank()) {
            r.setErrorMessage(error.length() > 2000 ? error.substring(0, 2000) : error);
        }
    }

    private void discard(Recording r) {
        flags.deleteByRecordingId(r.getId());
        segments.deleteByRecordingId(r.getId());
        stats.deleteByRecordingId(r.getId());
        recordings.delete(r);
        log.info("Usunięto pustą sesję na żywo {}", r.getId());
    }

    private Recording requireLive(UUID id) {
        Recording r = recordings.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Nie znaleziono sesji"));
        if (r.getSource() != Source.LIVE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "To nie jest sesja na żywo");
        }
        return r;
    }

    private static String hostOf(String url) {
        try {
            String host = URI.create(url.trim()).getHost();
            return host == null ? "strumień" : host;
        } catch (IllegalArgumentException e) {
            return "strumień";
        }
    }
}
