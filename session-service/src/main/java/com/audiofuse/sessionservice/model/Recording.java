package com.audiofuse.sessionservice.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(
        name="recording",
        indexes = @Index(name = "idx_recording_user_created", columnList = "user_id, created_at")
)
@Setter
@Getter
@NoArgsConstructor
public class Recording {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Version
    private long version;

    @Column(nullable = false, name="user_id")
    private UUID userID;

    @Column(nullable = false, name="original_name")
    private String originalName;

    @Column(nullable = false, name="content_type")
    private String contentType;

    @Column(nullable = false, name="size_bytes")
    private Long sizeBytes;

    @Column(name="duration_s")
    private Double durationS;

    @Column( name="sample_rate")
    private Integer sampleRate;

    @Column(name="channels")
    private Integer channels;

    @Column(nullable = false, name="source")
    @Enumerated(EnumType.STRING)
    private Source source;

    @Column(nullable = false, name="status")
    @Enumerated(EnumType.STRING)
    private RecordingStatus status;

    @Column(nullable = false, name="progress")
    private Double progress = 0.0;

    @Column(name="error_message", length=2000)
    private String errorMessage;

    @Column(name="object_key_original")
    private String objectKeyOriginal;

    @Column(name="stream_url", length = 2048)
    private String streamUrl;

    @CreationTimestamp
    @Column(nullable = false, name="created_at", updatable = false)
    private Instant createdAt;

    @Column(name="analyzed_at")
    private Instant analyzedAt;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name="analysis_config", columnDefinition = "jsonb")
    private Map<String, Object> analysisConfig;
}
