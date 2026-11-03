package com.groupd.roborally.game.dto.request;

public record PlayerReadyRequest(String playerId, boolean isReady, Integer expectedRound) {
    public PlayerReadyRequest(String playerId, boolean isReady) { this(playerId, isReady, null); }
}