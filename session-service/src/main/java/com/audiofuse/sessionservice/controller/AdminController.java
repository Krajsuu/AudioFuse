package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.AdminStatsResponse;
import com.audiofuse.sessionservice.service.AdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminController {
    private final AdminService adminService;

    @GetMapping("/sessions/stats")
    public ResponseEntity<AdminStatsResponse> getAdminStats(){
        AdminStatsResponse stats = adminService.getSessionsStats();
        return ResponseEntity.status(HttpStatus.OK).body(stats);
    }

}
