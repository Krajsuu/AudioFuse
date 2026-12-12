package com.audiofuse.sessionservice.repository;

import com.audiofuse.sessionservice.model.Segment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface SegmentRepository extends JpaRepository<Segment, UUID> {
    List<Segment> findByRecordingIdOrderByIdxAsc(UUID recordingId);
    List<Segment> findByRecordingIdAndFlaggedTrueOrderByIdxAsc(UUID recordingId);
    List<Segment> findByRecordingIdAndIdxGreaterThanOrderByIdxAsc(UUID recordingId, Integer idx);
    boolean existsByRecordingIdAndIdx(UUID recordingId, Integer idx);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Segment s where s.recording.id = :recordingId")
    int deleteByRecordingId(@Param("recordingId") UUID recordingId);
}
