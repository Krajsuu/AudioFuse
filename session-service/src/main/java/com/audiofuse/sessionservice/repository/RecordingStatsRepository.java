package com.audiofuse.sessionservice.repository;

import com.audiofuse.sessionservice.model.RecordingStats;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface RecordingStatsRepository extends JpaRepository<RecordingStats, UUID> {
    Optional<RecordingStats> findByRecordingId(UUID recordingId);

    @Query("select coalesce(avg(s.rtf), 0.0) from RecordingStats s")
    double avgRtf();

    @Query("select coalesce(sum(s.mutedS), 0.0) from RecordingStats s")
    double sumMutedS();

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from RecordingStats s where s.recording.id = :recordingId")
    int deleteByRecordingId(@Param("recordingId") UUID recordingId);
}
