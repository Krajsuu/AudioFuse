package com.audiofuse.sessionservice.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(
        name="moderated_version",
        indexes = @Index(name = "idx_moderated_version_recording_created", columnList = "recording_id, created_at")
)
@Getter
@Setter
@NoArgsConstructor
public class ModeratedVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name="recording_id", nullable = false)
    private Recording recording;

    @Column(nullable = false, name="moderation_status", length = 16)
    @Enumerated(EnumType.STRING)
    private ModerationStatus moderationStatus;

    @Column(name="object_key")
    private String objectKey;

    @Column(name="size_bytes")
    private Long sizeBytes;

    @Column(columnDefinition = "text")
    private String error;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, name="flags_snapshot", columnDefinition = "jsonb")
    private List<Map<String, Object>> flagsSnapshot;

    @CreationTimestamp
    @Column(nullable = false, name="created_at", updatable = false)
    private Instant createdAt;
}
