package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.FlagResponse;
import com.audiofuse.sessionservice.DTO.UpdateFlagRequest;
import com.audiofuse.sessionservice.service.FlagService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/flags")
@RequiredArgsConstructor
public class FlagsController {
    private final FlagService flagService;

    @PatchMapping("/{id}")
    public FlagResponse update(@RequestHeader("X-User-Id") UUID userId,
                               @RequestHeader(value = "X-User-Role", required = false) String role,
                               @PathVariable UUID id,
                               @RequestBody UpdateFlagRequest request) {
        return flagService.updateStatus(userId, role, id, request.status());
    }
}
