package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.DTO.CreateSessionRequest;
import com.audiofuse.sessionservice.DTO.SessionItem;
import com.audiofuse.sessionservice.model.ModerationSession;
import com.audiofuse.sessionservice.repository.ModerationSessionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SessionService {
    private final ModerationSessionRepository moderationSessionRepository;

    public ModerationSession createSession(CreateSessionRequest request){

        ModerationSession session = new ModerationSession();
        session.setUserID(UUID.fromString(request.userId()));
        session.setWasCensored(request.wasCensored());
        session.setStartedAt(request.startedAt());
        session.setDurationSeconds(request.durationSeconds());
        session.setAvgLatencyMs(request.avgLatencyMs());
        session.setCensoredSegmentCount(request.censoredSegmentCount());
        session.setFlaggedCategories(request.flaggedCategories());


        return moderationSessionRepository.save(session);
    }

    public List<SessionItem> getUserSessionHistory(UUID userId){
        return moderationSessionRepository.findByUserIDOrderByStartedAtDesc(userId).stream()
                .map(s -> new SessionItem(s.getId(), s.getStartedAt(), s.getDurationSeconds(),
                        s.getWasCensored(), s.getCensoredSegmentCount(), s.getAvgLatencyMs(),
                        List.copyOf(s.getFlaggedCategories())))
                .toList();
    }
}
