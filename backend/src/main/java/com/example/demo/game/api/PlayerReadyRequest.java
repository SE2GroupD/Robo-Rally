package com.example.demo.game.api;

public record PlayerReadyRequest(String playerId, boolean isReady) {}