package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.RecordingResponse;
import com.audiofuse.sessionservice.service.LiveSessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/internal/live")
@RequiredArgsConstructor
public class InternalLiveController {
    private final LiveSessionService live;

    public record CreateLiveRequest(UUID userId, String streamUrl) {}
    public record FinishLiveRequest(String error) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RecordingResponse create(@RequestBody CreateLiveRequest body) {
        return RecordingResponse.from(live.create(body.userId(), body.streamUrl()));
    }

    @PostMapping("/{id}/finish")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void finish(@PathVariable UUID id, @RequestBody(required = false) FinishLiveRequest body) {
        live.finish(id, body == null ? null : body.error());
    }
}
