package com.example.demo.game.application;

import com.example.demo.game.domain.Tile;
import com.example.demo.maps.domain.MapLayout;

import com.example.demo.game.domain.RobotSnapshot;
import com.example.demo.game.domain.RoundReplay;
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
public record GameStateView(
        UUID gameId,
        int width,
        int height,
        List<RobotSnapshot> robots,
        List<Tile> tiles,
        int round,
        List<String> lockedInPlayerIds,
        List<CheckpointProgressView> checkpointProgress,
        int totalCheckpoints,
        WinnerView winner,
        boolean stopped,
        RoundReplay lastResolution,
        List<PendingChoiceView> pendingChoices,
        MapLayout layout,
        AntennaView antenna) {
    public GameStateView {
        robots = List.copyOf(robots);
        tiles = List.copyOf(tiles);
        lockedInPlayerIds = List.copyOf(lockedInPlayerIds);
        checkpointProgress = List.copyOf(checkpointProgress);
        pendingChoices = List.copyOf(pendingChoices);
    }
}
