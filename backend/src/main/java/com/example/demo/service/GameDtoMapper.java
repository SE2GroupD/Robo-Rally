package com.example.demo.service;

import com.example.demo.dto.BoardStateDto;
import com.example.demo.dto.CheckpointProgressDto;
import com.example.demo.dto.RobotStateDto;
import com.example.demo.dto.WinnerDto;
import com.example.demo.model.GameBoard;

import java.util.List;
import java.util.UUID;

/** Turns live game state into the DTOs sent to clients. Read-only; callers hold the game lock. */
final class GameDtoMapper {

    private GameDtoMapper() {
    }

    static List<RobotStateDto> robotStates(ActiveGame game) {
        return game.getRobots().values().stream()
                .map(r -> new RobotStateDto(r.getPlayerId(), r.getPosition().x(), r.getPosition().y(), r.getDirection()))
                .toList();
    }

    static BoardStateDto boardState(UUID gameId, ActiveGame game) {
        List<String> lockedIn = game.getRobots().keySet().stream()
                .filter(id -> game.getDeck(id).isLockedIn())
                .toList();
        GameBoard board = game.getBoard();
        return new BoardStateDto(
                gameId,
                board.getWidth(),
                board.getHeight(),
                robotStates(game),
                board.getSpecialTiles(),
                game.getRound(),
                lockedIn,
                checkpointProgress(game),
                totalCheckpoints(board),
                winner(game),
                game.getLastResolution(),
                board.getLayout());
    }

    private static List<CheckpointProgressDto> checkpointProgress(ActiveGame game) {
        return game.getRobots().keySet().stream()
                .map(playerId -> new CheckpointProgressDto(
                        playerId,
                        game.getNextCheckpointFor(playerId),
                        game.getCompletedCheckpointsFor(playerId)))
                .toList();
    }

    private static int totalCheckpoints(GameBoard board) {
        return (int) board.getSpecialTiles().stream()
                .map(tile -> tile.checkpointNumber())
                .filter(number -> number != null)
                .distinct()
                .count();
    }

    private static WinnerDto winner(ActiveGame game) {
        return game.getWinnerPlayerId() == null ? null : new WinnerDto(game.getWinnerPlayerId());
    }
}
