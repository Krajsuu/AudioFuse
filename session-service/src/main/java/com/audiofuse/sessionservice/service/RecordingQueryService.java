package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.DTO.FlagResponse;
import com.audiofuse.sessionservice.DTO.RecordingDetailResponse;
import com.audiofuse.sessionservice.DTO.RecordingResponse;
import com.audiofuse.sessionservice.DTO.SegmentResponse;
import com.audiofuse.sessionservice.model.ModerationStatus;
import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.repository.FlagRepository;
import com.audiofuse.sessionservice.repository.ModeratedVersionRepository;
import com.audiofuse.sessionservice.repository.RecordingRepository;
import com.audiofuse.sessionservice.repository.RecordingStatsRepository;
import com.audiofuse.sessionservice.repository.SegmentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class RecordingQueryService {
    private final RecordingAccess access;
    private final RecordingRepository recordings;
    private final SegmentRepository segments;
    private final FlagRepository flags;
    private final RecordingStatsRepository stats;
    private final ModeratedVersionRepository moderatedVersions;

    public Page<RecordingResponse> listOwn(UUID userId, Pageable pageable) {
        return recordings.findByUserID(userId, pageable).map(RecordingResponse::from);
    }

    public Page<RecordingResponse> listAll(Pageable pageable) {
        return recordings.findAll(pageable).map(RecordingResponse::from);
    }

    public RecordingDetailResponse detail(UUID userId, String role, UUID recordingId) {
        Recording r = access.require(userId, role, recordingId);
        return RecordingDetailResponse.from(
                r,
                stats.findByRecordingId(recordingId).orElse(null),
                moderatedVersions.findFirstByRecordingIdAndModerationStatusOrderByCreatedAtDesc(recordingId, ModerationStatus.DONE).isPresent(),
                moderatedVersions.findFirstByRecordingIdOrderByCreatedAtDesc(recordingId).orElse(null)
        );
    }

    public List<SegmentResponse> segments(UUID userId, String role, UUID recordingId) {
        access.require(userId, role, recordingId);
        Map<UUID, List<FlagResponse>> flagsBySegment = flags.findByRecordingIdOrderByStartSAsc(recordingId).stream()
                .map(FlagResponse::from)
                .collect(Collectors.groupingBy(FlagResponse::segmentId));
        return segments.findByRecordingIdOrderByIdxAsc(recordingId).stream()
                .map(s -> SegmentResponse.from(s, flagsBySegment.getOrDefault(s.getId(), List.of())))
                .toList();
    }
}
