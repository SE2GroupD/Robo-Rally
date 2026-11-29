package com.groupd.roborally.game.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.MapLayout;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Polled by every client. `robots` are the current (post-resolution) positions,
 * `round` is the round currently being programmed, and `lastResolution` is the
 * replay of the round that just finished (null before the first one), and
 * `matchReplay` contains every completed round in order. While a
 * round is stopped for a choice, `lastResolution` is that round so far (same
 * `round` number) and `pendingChoices` names who the game is waiting on.
 * `stopped` means the race ended without a winner because fewer than 2 players
 * are left. `registerCounts` is how many of the 5 registers each player has
 * filled
 * (5 once their program is submitted): only the number, never which cards.
 */
public record GameStateResponse(
                UUID gameId,
                int width,
                int height,
                List<RobotStateResponse> robots,
                List<Tile> tiles,
                int round,
                List<String> lockedInPlayerIds,
                List<String> disconnectedPlayerIds,
                List<CheckpointProgressResponse> checkpointProgress,
                int totalCheckpoints,
                WinnerResponse winner,
                boolean stopped,
                RoundReplayResponse lastResolution,
                List<RoundReplayResponse> matchReplay,
                List<PendingChoiceResponse> pendingChoices,
                @JsonInclude(JsonInclude.Include.NON_NULL) MapLayout layout,
                @JsonInclude(JsonInclude.Include.NON_NULL) AntennaResponse antenna,
                long revision,
                Map<String, Boolean> readyPlayers,
                Map<String, Integer> registerCounts,
                String timedOutChoicePlayerId,
                CardType timedOutChoiceCard,
                @JsonInclude(JsonInclude.Include.NON_NULL) PauseStateResponse pauseState,
                java.time.Instant programmingDeadline) {

        public GameStateResponse(
                        UUID gameId,
                        int width,
                        int height,
                        List<RobotStateResponse> robots,
                        List<Tile> tiles,
                        int round,
                        List<String> lockedInPlayerIds,
                        List<String> disconnectedPlayerIds,
                        List<CheckpointProgressResponse> checkpointProgress,
                        int totalCheckpoints,
                        WinnerResponse winner,
                        boolean stopped,
                        RoundReplayResponse lastResolution,
                        List<RoundReplayResponse> matchReplay,
                        List<PendingChoiceResponse> pendingChoices,
                        MapLayout layout,
                        AntennaResponse antenna,
                        long revision,
                        Map<String, Boolean> readyPlayers,
                        Map<String, Integer> registerCounts,
                        String timedOutChoicePlayerId,
                        CardType timedOutChoiceCard) {
                this(gameId, width, height, robots, tiles, round, lockedInPlayerIds, disconnectedPlayerIds,
                                checkpointProgress, totalCheckpoints, winner, stopped, lastResolution, matchReplay,
                                pendingChoices, layout, antenna, revision, readyPlayers, registerCounts,
                                timedOutChoicePlayerId, timedOutChoiceCard, null, null);
        }

        public GameStateResponse(
                        UUID gameId,
                        int width,
                        int height,
                        List<RobotStateResponse> robots,
                        List<Tile> tiles,
                        int round,
                        List<String> lockedInPlayerIds,
                        List<String> disconnectedPlayerIds,
                        List<CheckpointProgressResponse> checkpointProgress,
                        int totalCheckpoints,
                        WinnerResponse winner,
                        boolean stopped,
                        RoundReplayResponse lastResolution,
                        List<RoundReplayResponse> matchReplay,
                        List<PendingChoiceResponse> pendingChoices,
                        MapLayout layout,
                        AntennaResponse antenna,
                        long revision,
                        Map<String, Boolean> readyPlayers,
                        Map<String, Integer> registerCounts) {
                this(gameId, width, height, robots, tiles, round, lockedInPlayerIds, disconnectedPlayerIds,
                                checkpointProgress, totalCheckpoints, winner, stopped, lastResolution, matchReplay,
                                pendingChoices, layout, antenna, revision, readyPlayers, registerCounts, null, null,
                                null, null);
        }

        public GameStateResponse(
                        UUID gameId,
                        int width,
                        int height,
                        List<RobotStateResponse> robots,
                        List<Tile> tiles,
                        int round,
                        List<String> lockedInPlayerIds,
                        List<String> disconnectedPlayerIds,
                        List<CheckpointProgressResponse> checkpointProgress,
                        int totalCheckpoints,
                        WinnerResponse winner,
                        boolean stopped,
                        RoundReplayResponse lastResolution,
                        List<RoundReplayResponse> matchReplay,
                        List<PendingChoiceResponse> pendingChoices,
                        MapLayout layout,
                        AntennaResponse antenna,
                        long revision,
                        Map<String, Boolean> readyPlayers) {
                this(gameId, width, height, robots, tiles, round, lockedInPlayerIds, disconnectedPlayerIds,
                                checkpointProgress, totalCheckpoints, winner, stopped, lastResolution, matchReplay,
                                pendingChoices, layout, antenna, revision, readyPlayers, Map.of(), null, null, null, null);
        }
}
