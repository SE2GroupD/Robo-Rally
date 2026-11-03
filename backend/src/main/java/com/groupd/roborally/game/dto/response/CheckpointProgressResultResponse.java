package com.groupd.roborally.game.dto.response;

import java.util.List;

public record CheckpointProgressResultResponse(
        String playerId,
        int nextCheckpoint,
        List<Integer> completedCheckpoints) {
    public CheckpointProgressResultResponse {
        completedCheckpoints = List.copyOf(completedCheckpoints);
    }
}
