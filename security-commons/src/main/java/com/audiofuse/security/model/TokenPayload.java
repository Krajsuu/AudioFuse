package com.audiofuse.security.model;

public record TokenPayload(String email, String role, String userId) {
}
