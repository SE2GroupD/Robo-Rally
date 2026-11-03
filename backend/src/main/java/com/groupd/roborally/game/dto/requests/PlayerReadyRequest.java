package com.groupd.roborally.game.dto.requests;

public record PlayerReadyRequest(String playerId, boolean isReady) {}