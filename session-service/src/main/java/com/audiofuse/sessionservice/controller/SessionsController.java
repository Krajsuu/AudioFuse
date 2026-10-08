package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.SessionsHistoryResponse;
import com.audiofuse.sessionservice.service.SessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/sessions")
@RequiredArgsConstructor
public class SessionsController {
    private final SessionService sessionService;

    @GetMapping("/history")
    public ResponseEntity<SessionsHistoryResponse> userSessionsHistory(@RequestHeader("X-User-Id") String userId){
        UUID uuidOfId = UUID.fromString(userId);
        SessionsHistoryResponse response = new SessionsHistoryResponse(sessionService.getUserSessionHistory(uuidOfId));
        return ResponseEntity.status(HttpStatus.OK).body(response);

    }
}
