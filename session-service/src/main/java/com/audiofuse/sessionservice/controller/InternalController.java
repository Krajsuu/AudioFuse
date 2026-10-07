package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.CreateSessionRequest;
import com.audiofuse.sessionservice.service.SessionService;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import org.hibernate.Session;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/internal")
@RequiredArgsConstructor
public class InternalController {
    private final SessionService sessionService;

    @PostMapping("/sessions")
    public ResponseEntity<String> sessions(@RequestBody CreateSessionRequest request){
        sessionService.createSession(request);
        return ResponseEntity.status(HttpStatus.OK).body("sessions dziala");
    }
}
