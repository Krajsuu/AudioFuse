package com.audiofuse.sessionservice.repository;

import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.model.RecordingStatus;
import com.audiofuse.sessionservice.model.Source;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RecordingRepository extends JpaRepository<Recording, UUID> {
    Page<Recording> findByUserID(UUID userID, Pageable pageable);
    Optional<Recording> findByIdAndUserID(UUID id, UUID userID);
    List<Recording> findByUserIDAndStatusIn(UUID userID, Collection<RecordingStatus> statuses);

    @Modifying
    @Query("update Recording r set r.progress = :progress where r.id = :id")
    int updateProgress(@Param("id") UUID id, @Param("progress") double progress);

    long countByStatus(RecordingStatus status);

    long countBySource(Source source);

    @Query("select coalesce(sum(r.durationS), 0.0) from Recording r")
    double sumDurationS();
}
