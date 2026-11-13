package com.groupd.roborally.game.dto.response;

/** A checkpoint claimed during a recorded replay phase. */
public record CheckpointEventResponse(String playerId, int checkpointNumber) {
}
