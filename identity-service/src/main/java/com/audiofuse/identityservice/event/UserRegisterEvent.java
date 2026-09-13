package com.audiofuse.identityservice.event;

import com.fasterxml.jackson.annotation.JsonProperty;

public record UserRegisterEvent(String email, @JsonProperty("token") String token) {}
