package com.groupd.roborally.game.dto.result;

import java.util.List;

public record CheckpointProgressResultDto(
        String playerId,
        int nextCheckpoint,
        List<Integer> completedCheckpoints) {
    public CheckpointProgressResultDto {
        completedCheckpoints = List.copyOf(completedCheckpoints);
    }
}
