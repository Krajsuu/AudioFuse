package com.audiofuse.sessionservice.DTO;


import java.util.List;

public record SessionsHistoryResponse(List<SessionItem> sessions) {
}
