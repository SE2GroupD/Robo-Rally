package com.example.demo.game.api;

public record PlayerReadyEvent(String playerId, boolean isReady) {}