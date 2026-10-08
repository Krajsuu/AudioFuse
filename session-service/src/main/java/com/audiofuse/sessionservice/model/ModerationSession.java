package com.audiofuse.sessionservice.model;


import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name="moderation_session")
@Getter
@Setter
@NoArgsConstructor
public class ModerationSession {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(unique = false, nullable = false)
    private UUID userID;

    @Column(unique = false, nullable = false)
    private int durationSeconds;

    @Column(unique = false, nullable = false)
    private Boolean wasCensored;

    @Column(unique = false, nullable = false)
    private int censoredSegmentCount;

    @Column(unique = false, nullable = false)
    private int avgLatencyMs;

    @ElementCollection
    private List<String> flaggedCategories;

    @Column(unique = false, nullable = false)
    private Instant startedAt;

    @CreationTimestamp
    @Column(unique = false, nullable = false)
    private Timestamp createdAt;
}
