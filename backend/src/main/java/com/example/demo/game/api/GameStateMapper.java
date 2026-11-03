package com.example.demo.game.api;

import com.example.demo.game.application.GameStateView;
import com.example.demo.game.application.PlayerHandView;

/** Transport conversion only; input snapshots have already been captured under the session lock. */
public final class GameStateMapper {
    private GameStateMapper() {}

    public static PlayerHandDto hand(PlayerHandView view) {
        return new PlayerHandDto(view.playerId(), view.cards(), view.drawPileCount(), view.discardPileCount(),
                view.lockedRegisters(), view.isLockedIn());
    }

    public static BoardStateDto board(GameStateView view) {
        return new BoardStateDto(view.gameId(), view.width(), view.height(),
                view.robots().stream().map(ReplayMapper::robot).toList(), view.tiles(), view.round(),
                view.lockedInPlayerIds(), view.checkpointProgress().stream().map(progress ->
                        new CheckpointProgressDto(progress.playerId(), progress.nextCheckpoint(),
                                progress.completedCheckpoints())).toList(),
                view.totalCheckpoints(), view.winner() == null ? null : new WinnerDto(view.winner().playerId()),
                view.stopped(), ReplayMapper.toDto(view.lastResolution()),
                view.pendingChoices().stream().map(choice -> new PendingChoiceDto(choice.playerId(),
                        choice.registerNumber(), choice.card(), choice.options())).toList(),
                view.layout(), view.antenna() == null ? null : new AntennaDto(view.antenna().x(),
                        view.antenna().y(), view.antenna().facing()));
    }
}
