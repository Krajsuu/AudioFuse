package com.audiofuse.notificationservice.DTO;

import com.fasterxml.jackson.annotation.JsonProperty;

public record UserRegistrationEvent(String email, @JsonProperty("token") String token) {
}
