package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.DTO.FlagResponse;
import com.audiofuse.sessionservice.model.Flag;
import com.audiofuse.sessionservice.model.FlagStatus;
import com.audiofuse.sessionservice.model.RecordingStatus;
import com.audiofuse.sessionservice.repository.FlagRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FlagService {
    private final FlagRepository flags;
    private final StatsService statsService;

    @Transactional
    public FlagResponse updateStatus(UUID userId, String role, UUID flagId, FlagStatus status) {
        if (status == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pole status jest wymagane (ACTIVE/DISMISSED)");
        }
        Flag f = (RecordingAccess.isAdmin(role) ? flags.findById(flagId) : flags.findByIdAndRecordingUserID(flagId, userId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Nie znaleziono oznaczenia"));
        if (f.getRecording().getStatus() != RecordingStatus.DONE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Analiza nagrania nie jest zakończona");
        }
        if (f.getStatus() != status) {
            f.setStatus(status);
            f.setDismissedAt(status == FlagStatus.DISMISSED ? Instant.now() : null);
            flags.flush();
            statsService.recompute(f.getRecording(), null);
        }
        return FlagResponse.from(f);
    }
}
