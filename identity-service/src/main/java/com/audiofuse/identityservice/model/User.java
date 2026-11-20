package com.audiofuse.identityservice.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name="users")
@Getter
@Setter
@NoArgsConstructor
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, name="email")
    private String email;

    @Column(nullable = false, name="password_hash")
    private String passwordHash;

    @Column(nullable = false, name="role")
    @Enumerated(EnumType.STRING)
    private Role role;

    @Column(nullable = false, name="is_enabled")
    private Boolean isEnabled = Boolean.FALSE;

    @CreationTimestamp
    @Column(nullable = false, name="created_at", updatable = false)
    private Instant createdAt;
}
