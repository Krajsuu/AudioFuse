package com.audiofuse.sessionservice.model;


import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name="recording_stats")
@Getter
@Setter
@NoArgsConstructor
public class RecordingStats {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name="recording_id", nullable = false, unique = true)
    private Recording recording;

    @Column(nullable = false, name="word_count")
    private Integer wordCount;

    @Column(nullable = false, name="segment_count")
    private Integer segmentCount;

    @Column(nullable = false, name="flagged_segment_count")
    private Integer flaggedSegmentCount;

    @Column(nullable = false, name="flag_count")
    private Integer flagCount;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, name="category_counts", columnDefinition = "jsonb")
    private Map<String, Integer> categoryCounts;

    @Column(nullable = false, name="muted_s")
    private Double mutedS;

    @Column(nullable = false, name="processing_s")
    private Double processingS;

    @Column(name="rtf")
    private Double rtf;

    @UpdateTimestamp
    @Column(nullable = false, name="updated_at")
    private Instant updatedAt;
}
