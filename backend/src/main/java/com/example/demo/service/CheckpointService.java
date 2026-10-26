package com.example.demo.service;

import com.example.demo.model.GameBoard;
import com.example.demo.model.Robot;

/**
 * Checkpoint rules: a robot scores a checkpoint by standing on the next one in
 * order, and the first player to score the last one wins. ActiveGame only stores
 * the progress and the winner.
 */
public class CheckpointService {

    /** Advances the player's progress if the robot stands on its next checkpoint. */
    public boolean claimIfNext(ActiveGame game, Robot robot) {
        if (game.hasWinner()) {
            return false;
        }

        String playerId = robot.getPlayerId();
        int nextCheckpoint = game.getNextCheckpointFor(playerId);
        GameBoard board = game.getBoard();

        Integer reached = board.checkpointAt(robot.getPosition());
        if (!Integer.valueOf(nextCheckpoint).equals(reached)) {
            return false;
        }

        game.advanceCheckpointFor(playerId);
        if (nextCheckpoint == board.finalCheckpointNumber()) {
            game.declareWinner(playerId);
        }
        return true;
    }

    public void claimForAll(ActiveGame game) {
        game.getRobots().values().forEach(robot -> claimIfNext(game, robot));
    }
}
