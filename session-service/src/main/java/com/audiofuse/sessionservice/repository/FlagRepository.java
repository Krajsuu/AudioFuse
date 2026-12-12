package com.audiofuse.sessionservice.repository;

import com.audiofuse.sessionservice.DTO.CategoryCount;
import com.audiofuse.sessionservice.model.Flag;
import com.audiofuse.sessionservice.model.FlagAction;
import com.audiofuse.sessionservice.model.FlagStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FlagRepository extends JpaRepository<Flag, UUID> {
    List<Flag> findByRecordingIdOrderByStartSAsc(UUID recordingId);
    List<Flag> findBySegmentIdOrderByStartSAsc(UUID segmentId);
    List<Flag> findByRecordingIdAndStatusAndActionOrderByStartSAsc(UUID recordingId, FlagStatus status, FlagAction action);
    Optional<Flag> findByIdAndRecordingUserID(UUID id, UUID userID);

    long countByRecordingIdAndStatus(UUID recordingId, FlagStatus status);

    @Query("""
    select f.category as category, count(f) as total
    from Flag f
    where f.recording.id = :recordingId and f.status = com.audiofuse.sessionservice.model.FlagStatus.ACTIVE
    group by f.category
    order by count(f) desc
""")
    List<CategoryCount> countActiveByCategory(@Param("recordingId") UUID recordingId);

    @Query("""
    select coalesce(sum(f.endS - f.startS), 0.0)
    from Flag f
    where f.recording.id = :recordingId
      and f.status = com.audiofuse.sessionservice.model.FlagStatus.ACTIVE
      and f.action = com.audiofuse.sessionservice.model.FlagAction.MUTE
""")
    double sumMutedSeconds(@Param("recordingId") UUID recordingId);

    @Query("""
    select f.category as category, count(f) as total
    from Flag f
    where f.status = com.audiofuse.sessionservice.model.FlagStatus.ACTIVE
    group by f.category
    order by count(f) desc
""")
    List<CategoryCount> countAllActiveByCategory();

    @Query("""
    select count(distinct f.recording.id)
    from Flag f
    where f.status = com.audiofuse.sessionservice.model.FlagStatus.ACTIVE
      and f.action = com.audiofuse.sessionservice.model.FlagAction.MUTE
""")
    long countRecordingsWithMutedFlags();

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Flag f where f.recording.id = :recordingId")
    int deleteByRecordingId(@Param("recordingId") UUID recordingId);
}
