package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.AdminDistributionsResponse;
import com.audiofuse.sessionservice.DTO.AdminStatsResponse;
import com.audiofuse.sessionservice.DTO.AdminSystemResponse;
import com.audiofuse.sessionservice.DTO.AdminTimelineResponse;
import com.audiofuse.sessionservice.service.AdminStatsService;
import com.audiofuse.sessionservice.service.SystemStatusService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminController {
    private final AdminStatsService adminStats;
    private final SystemStatusService systemStatus;

    @GetMapping("/stats")
    public AdminStatsResponse stats() {
        return adminStats.stats();
    }

    @GetMapping("/stats/timeline")
    public AdminTimelineResponse timeline(@RequestParam(defaultValue = "30") int days) {
        return adminStats.timeline(days);
    }

    @GetMapping("/stats/distributions")
    public AdminDistributionsResponse distributions() {
        return adminStats.distributions();
    }

    @GetMapping("/system")
    public AdminSystemResponse system() {
        return systemStatus.status();
    }
}
