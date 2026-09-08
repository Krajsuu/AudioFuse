package com.audiofuse.identityservice.DTO;

public record RegisterRequest(
        String email,
        String password
) { }
