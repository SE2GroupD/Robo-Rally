package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.MapLayout;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.UUID;

/**
 * Polled by every client. `robots` are the current (post-resolution) positions,
 * `round` is the round currently being programmed, and `lastResolution` is the
 * replay of the round that just finished (null before the first one). While a
 * round is stopped for a choice, `lastResolution` is that round so far (same
 * `round` number) and `pendingChoices` names who the game is waiting on.
 * `stopped` means the race ended without a winner because fewer than 2 players are left.
 */
public record GameStateResponse(
        UUID gameId,
        int width,
        int height,
        List<RobotStateDto> robots,
        List<Tile> tiles,
        int round,
        List<String> lockedInPlayerIds,
        List<CheckpointProgressDto> checkpointProgress,
        int totalCheckpoints,
        WinnerDto winner,
        boolean stopped,
        RoundReplayDto lastResolution,
        List<PendingChoiceDto> pendingChoices,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        MapLayout layout,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        AntennaDto antenna) {
}
