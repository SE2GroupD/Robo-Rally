package com.groupd.roborally.game.api;

import java.util.List;

public record CheckpointProgressDto(
        String playerId,
        int nextCheckpoint,
        List<Integer> completedCheckpoints) {
}
