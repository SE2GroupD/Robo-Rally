package com.groupd.roborally.game.mapper;

import com.groupd.roborally.game.dto.response.PendingChoiceDto;
import com.groupd.roborally.game.dto.response.WinnerDto;
import com.groupd.roborally.game.dto.response.GameStateResponse;
import com.groupd.roborally.game.dto.response.AntennaDto;
import com.groupd.roborally.game.dto.response.CheckpointProgressDto;
import com.groupd.roborally.game.dto.response.PlayerHandDto;
import com.groupd.roborally.game.dto.result.GameStateResultDto;
import com.groupd.roborally.game.dto.result.PlayerHandResultDto;

/** Transport conversion only; input snapshots have already been captured under the session lock. */
public final class GameStateMapper {
    private GameStateMapper() {}

    public static PlayerHandDto mapToPlayerHandDto(PlayerHandResultDto view) {
        return new PlayerHandDto(view.playerId(), view.cards(), view.drawPileCount(), view.discardPileCount(),
                view.lockedRegisters(), view.isLockedIn());
    }

    public static GameStateResponse mapToGameStateResponse(GameStateResultDto view) {
        return new GameStateResponse(view.gameId(), view.width(), view.height(),
                view.robots().stream().map(RoundReplayMapper::mapToRobotStateDto).toList(), view.tiles(), view.round(),
                view.lockedInPlayerIds(), view.checkpointProgress().stream().map(progress ->
                        new CheckpointProgressDto(progress.playerId(), progress.nextCheckpoint(),
                                progress.completedCheckpoints())).toList(),
                view.totalCheckpoints(), view.winner() == null ? null : new WinnerDto(view.winner().playerId()),
                view.stopped(), RoundReplayMapper.mapToRoundReplayDto(view.lastResolution()),
                view.pendingChoices().stream().map(choice -> new PendingChoiceDto(choice.playerId(),
                        choice.registerNumber(), choice.card(), choice.options())).toList(),
                view.layout(), view.antenna() == null ? null : new AntennaDto(view.antenna().x(),
                        view.antenna().y(), view.antenna().facing()));
    }
}
