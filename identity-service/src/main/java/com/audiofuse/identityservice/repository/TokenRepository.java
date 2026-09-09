package com.audiofuse.identityservice.repository;

import com.audiofuse.identityservice.model.VerificationToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface TokenRepository extends JpaRepository<VerificationToken, UUID> {
    Optional<VerificationToken> findByTokenValue(String token);
}
