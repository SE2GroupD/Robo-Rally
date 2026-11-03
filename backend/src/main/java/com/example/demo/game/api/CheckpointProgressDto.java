package com.example.demo.game.api;

import java.util.List;

public record CheckpointProgressDto(
        String playerId,
        int nextCheckpoint,
        List<Integer> completedCheckpoints) {
}
