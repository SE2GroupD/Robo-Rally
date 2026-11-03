package com.groupd.roborally.game.application;

import com.groupd.roborally.game.domain.Tile;
import com.groupd.roborally.maps.domain.MapLayout;

import com.groupd.roborally.game.domain.RobotSnapshot;
import com.groupd.roborally.game.domain.RoundReplay;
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
public record GameStateResultDto(
        UUID gameId,
        int width,
        int height,
        List<RobotSnapshot> robots,
        List<Tile> tiles,
        int round,
        List<String> lockedInPlayerIds,
        List<CheckpointProgressResultDto> checkpointProgress,
        int totalCheckpoints,
        WinnerResultDto winner,
        boolean stopped,
        RoundReplay lastResolution,
        List<PendingChoiceResultDto> pendingChoices,
        MapLayout layout,
        AntennaResultDto antenna) {
    public GameStateResultDto {
        robots = List.copyOf(robots);
        tiles = List.copyOf(tiles);
        lockedInPlayerIds = List.copyOf(lockedInPlayerIds);
        checkpointProgress = List.copyOf(checkpointProgress);
        pendingChoices = List.copyOf(pendingChoices);
    }
}
