package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.repository.RecordingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class RecordingAccess {
    private final RecordingRepository recordings;

    public Recording require(UUID userId, String role, UUID recordingId) {
        return recordings.findByIdAndUserID(recordingId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Nie znaleziono nagrania"));
    }
}
