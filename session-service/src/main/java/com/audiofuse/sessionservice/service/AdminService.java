package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.DTO.AdminStatsResponse;
import com.audiofuse.sessionservice.DTO.CategoryCount;
import com.audiofuse.sessionservice.DTO.OverallStats;
import com.audiofuse.sessionservice.repository.ModerationSessionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminService {
    private final ModerationSessionRepository moderationSessionRepository;

    public AdminStatsResponse getSessionsStats(){
        OverallStats stats = moderationSessionRepository.getOverallStats();
        List<CategoryCount> categoryCounts = moderationSessionRepository.countByCategory();

        return new AdminStatsResponse(
                stats.total(),
                stats.total() == 0 ? 0 : 100.0 * stats.censored() / stats.total(),
                stats.avgLatencyMs(),
                categoryCounts.stream().collect(Collectors.toMap(CategoryCount::getCategory, CategoryCount::getTotal, (a, b) -> a ,LinkedHashMap::new))
        );
    }
}
