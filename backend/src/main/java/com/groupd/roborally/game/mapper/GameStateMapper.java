package com.groupd.roborally.game.mapper;

import com.groupd.roborally.game.dto.response.PendingChoiceResponse;
import com.groupd.roborally.game.dto.response.WinnerResponse;
import com.groupd.roborally.game.dto.response.GameStateResponse;
import com.groupd.roborally.game.dto.response.AntennaResponse;
import com.groupd.roborally.game.dto.response.CheckpointProgressResponse;
import com.groupd.roborally.game.dto.response.PlayerHandResponse;
import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.dto.response.PauseStateResponse;
import com.groupd.roborally.game.dto.response.PauseStateResultResponse;

/**
 * Transport conversion only; input snapshots have already been captured under
 * the room coordination lock.
 */
public final class GameStateMapper {
    private GameStateMapper() {
    }

        public static PlayerHandResponse mapToPlayerHandResponse(PlayerHandResultResponse view) {
                return new PlayerHandResponse(view.playerId(), view.cards(), view.drawPileCount(),
                                view.discardPileCount(),
                                view.lockedRegisters(), view.isLockedIn(), view.draftRegisters(), view.autoProgram(), view.autoRegisterIndexes(), view.autoProgramRound());
        }

    public static GameStateResponse mapToGameStateResponse(GameStateResultResponse view) {
        return new GameStateResponse(view.gameId(), view.width(), view.height(),
                view.robots().stream().map(RoundReplayMapper::mapToRobotStateResponse).toList(), view.tiles(), view.round(),
                view.lockedInPlayerIds(), view.disconnectedPlayerIds(),
                view.checkpointProgress().stream().map(progress ->
                        new CheckpointProgressResponse(progress.playerId(), progress.nextCheckpoint(),
                                progress.completedCheckpoints())).toList(),
                view.totalCheckpoints(), view.winner() == null ? null : new WinnerResponse(view.winner().playerId()),
                view.stopped(), RoundReplayMapper.mapToRoundReplayResponse(view.lastResolution()),
                view.matchReplay().stream().map(RoundReplayMapper::mapToRoundReplayResponse).toList(),
                view.pendingChoices().stream().map(choice -> new PendingChoiceResponse(choice.playerId(),
                        choice.registerNumber(), choice.card(), choice.options(), choice.kind(), choice.directions(), choice.deadline(), choice.presentationId())).toList(),
                view.layout(), view.antenna() == null ? null : new AntennaResponse(view.antenna().x(),
                        view.antenna().y(), view.antenna().facing()), view.revision(), view.readyPlayers(),
                view.registerCounts(), view.timedOutChoicePlayerId(), view.timedOutChoiceCard(),
                mapToPauseStateResponse(view.pauseState()), view.programmingDeadline());
    }

    private static PauseStateResponse mapToPauseStateResponse(PauseStateResultResponse pause) {
        if (pause == null) {
            return null;
        }
        return new PauseStateResponse(
                pause.round(),
                pause.requestedByPlayerId(),
                pause.status(),
                pause.votes(),
                pause.voteEndsAtEpochMs(),
                pause.requestedResumeAtEpochMs(),
                pause.pauseEndsAtEpochMs(),
                pause.resumeReadyPlayerIds(),
                pause.pausedInCurrentRound());
    }
}
