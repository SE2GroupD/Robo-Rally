package com.groupd.roborally.game.application;

import java.util.List;

public record CheckpointProgressResultDto(
        String playerId,
        int nextCheckpoint,
        List<Integer> completedCheckpoints) {
    public CheckpointProgressResultDto {
        completedCheckpoints = List.copyOf(completedCheckpoints);
    }
}
