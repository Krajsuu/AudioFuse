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
    public static final String ADMIN_ROLE = "ROLE_ADMIN";

    private final RecordingRepository recordings;

    public static boolean isAdmin(String role) {
        return ADMIN_ROLE.equals(role);
    }

    public Recording require(UUID userId, String role, UUID recordingId) {
        return (isAdmin(role) ? recordings.findById(recordingId) : recordings.findByIdAndUserID(recordingId, userId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Nie znaleziono nagrania"));
    }
}
