package com.audiofuse.sessionservice.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(
        name="segment",
        uniqueConstraints = @UniqueConstraint(columnNames = {"recording_id", "idx"})
)
@Setter
@Getter
@NoArgsConstructor
public class Segment {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recording_id", nullable = false)
    private Recording recording;

    @Column(nullable = false)
    private Integer idx;

    @Column(nullable = false, name="start_s")
    private Double startS;

    @Column(nullable = false, name="end_s")
    private Double endS;

    @Column(nullable = false, name="transcript", columnDefinition = "text")
    private String transcript;

    @Column(nullable = false, name="flagged")
    private Boolean flagged;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, name="words", columnDefinition = "jsonb")
    private List<Map<String, Object>> words;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, name="scores", columnDefinition = "jsonb")
    private Map<String, Object> scores;

    @Column(nullable = false, name="stt_ms")
    private Integer sttMs;

    @Column(name="moderation_ms")
    private Integer moderationMs;


}
