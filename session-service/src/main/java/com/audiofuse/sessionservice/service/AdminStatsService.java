package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.DTO.AdminStatsResponse;
import com.audiofuse.sessionservice.DTO.CategoryCount;
import com.audiofuse.sessionservice.model.RecordingStatus;
import com.audiofuse.sessionservice.repository.FlagRepository;
import com.audiofuse.sessionservice.repository.RecordingRepository;
import com.audiofuse.sessionservice.repository.RecordingStatsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminStatsService {
    private final RecordingRepository recordings;
    private final RecordingStatsRepository stats;
    private final FlagRepository flags;

    public AdminStatsResponse stats() {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (RecordingStatus s : RecordingStatus.values()) {
            byStatus.put(s.name(), recordings.countByStatus(s));
        }
        long done = byStatus.get(RecordingStatus.DONE.name());
        long withMutes = flags.countRecordingsWithMutedFlags();

        return new AdminStatsResponse(
                recordings.count(),
                byStatus,
                recordings.sumDurationS(),
                stats.avgRtf(),
                withMutes,
                done == 0 ? 0.0 : 100.0 * withMutes / done,
                flags.countAllActiveByCategory().stream().collect(Collectors.toMap(
                        CategoryCount::getCategory, CategoryCount::getTotal, (a, b) -> a, LinkedHashMap::new))
        );
    }
}
