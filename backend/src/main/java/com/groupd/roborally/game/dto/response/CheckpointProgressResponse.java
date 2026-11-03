package com.groupd.roborally.game.dto.response;

import java.util.List;

public record CheckpointProgressResponse(
        String playerId,
        int nextCheckpoint,
        List<Integer> completedCheckpoints) {
}
