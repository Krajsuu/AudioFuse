package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.AdminStatsResponse;
import com.audiofuse.sessionservice.DTO.RecordingResponse;
import com.audiofuse.sessionservice.service.AdminStatsService;
import com.audiofuse.sessionservice.service.RecordingQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Dostęp tylko dla ROLE_ADMIN: gateway sprawdza rolę dla /api/admin/**. */
@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminController {
    private final AdminStatsService adminStats;
    private final RecordingQueryService queries;

    @GetMapping("/stats")
    public AdminStatsResponse stats() {
        return adminStats.stats();
    }

    @GetMapping("/recordings")
    public Page<RecordingResponse> recordings(@PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC)
                                              Pageable pageable) {
        return queries.listAll(pageable);
    }
}
