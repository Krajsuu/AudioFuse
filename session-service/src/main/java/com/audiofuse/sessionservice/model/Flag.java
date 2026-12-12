package com.audiofuse.sessionservice.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name="flag",
        indexes = @Index(name = "idx_flag_recording_status", columnList = "recording_id, status")
)
@Getter
@Setter
@NoArgsConstructor
public class Flag {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name="recording_id", nullable = false)
    private Recording recording;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name="segment_id", nullable = false)
    private Segment segment;

    @Column(nullable = false, name="start_s")
    private Double startS;

    @Column(nullable = false, name="end_s")
    private Double endS;

    @Column(nullable = false, name="text", length=1000)
    private String text;

    @Column(nullable = false, name="category")
    private String category;

    // brak dla oznaczeń dodanych przez użytkownika (FlagSource.USER)
    @Column(name="score")
    private Double score;

    @Column(nullable = false, name="source")
    @Enumerated(EnumType.STRING)
    private FlagSource source;

    @Column(nullable = false, name="action")
    @Enumerated(EnumType.STRING)
    private FlagAction action;

    @Column(nullable = false, name="status")
    @Enumerated(EnumType.STRING)
    private FlagStatus status = FlagStatus.ACTIVE;

    @Column(name="dismissed_at")
    private Instant dismissedAt;

    @CreationTimestamp
    @Column(nullable = false, name="created_at", updatable = false)
    private Instant createdAt;
}
