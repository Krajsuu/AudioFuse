package com.audiofuse.sessionservice.repository;

import com.audiofuse.sessionservice.model.ModeratedVersion;
import com.audiofuse.sessionservice.model.ModerationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ModeratedVersionRepository extends JpaRepository<ModeratedVersion, UUID> {
    Optional<ModeratedVersion> findFirstByRecordingIdOrderByCreatedAtDesc(UUID recordingId);
    List<ModeratedVersion> findByRecordingIdOrderByCreatedAtDesc(UUID recordingId);
    Optional<ModeratedVersion> findFirstByRecordingIdAndModerationStatusOrderByCreatedAtDesc(UUID recordingId, ModerationStatus status);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from ModeratedVersion v where v.recording.id = :recordingId")
    int deleteByRecordingId(@Param("recordingId") UUID recordingId);
}
