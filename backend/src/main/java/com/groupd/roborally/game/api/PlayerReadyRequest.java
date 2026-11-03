package com.groupd.roborally.game.api;

public record PlayerReadyRequest(String playerId, boolean isReady) {}