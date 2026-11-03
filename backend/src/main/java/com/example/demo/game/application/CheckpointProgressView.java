package com.example.demo.game.application;

import java.util.List;

public record CheckpointProgressView(
        String playerId,
        int nextCheckpoint,
        List<Integer> completedCheckpoints) {
    public CheckpointProgressView {
        completedCheckpoints = List.copyOf(completedCheckpoints);
    }
}
