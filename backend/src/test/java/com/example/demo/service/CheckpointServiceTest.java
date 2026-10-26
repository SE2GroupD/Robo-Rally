package com.example.demo.service;

import com.example.demo.model.Direction;
import com.example.demo.model.GameBoard;
import com.example.demo.model.Position;
import com.example.demo.model.ResolutionPhase;
import com.example.demo.model.Robot;
import com.example.demo.model.Tile;

import com.example.demo.service.engine.MovementResolver;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CheckpointServiceTest {

    private final CheckpointService checkpoints = new CheckpointService();

    private static ActiveGame gameWithCheckpoints() {
        GameBoard board = new GameBoard(
                5,
                5,
                List.of(Tile.checkpoint(1, 1, 1), Tile.checkpoint(2, 1, 2), Tile.checkpoint(3, 3, 2)),
                List.of());
        return new ActiveGame(board);
    }

    @Test
    void playerStartsNeedingFirstCheckpoint() {
        ActiveGame game = gameWithCheckpoints();
        game.addPlayer("player-1", new Position(0, 0), Direction.EAST);

        assertEquals(1, game.getNextCheckpointFor("player-1"));
        assertEquals(List.of(), game.getCompletedCheckpointsFor("player-1"));
        assertFalse(game.hasWinner());
        assertNull(game.getWinnerPlayerId());
    }

    @Test
    void creditsTheNextRequiredCheckpoint() {
        ActiveGame game = gameWithCheckpoints();
        game.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        Robot robot = game.getRobots().get("player-1");

        assertTrue(checkpoints.claimIfNext(game, robot));
        assertEquals(2, game.getNextCheckpointFor("player-1"));
        assertEquals(List.of(1), game.getCompletedCheckpointsFor("player-1"));
    }

    @Test
    void ignoresLaterCheckpointBeforeEarlierOne() {
        ActiveGame game = gameWithCheckpoints();
        game.addPlayer("player-1", new Position(3, 3), Direction.EAST);
        Robot robot = game.getRobots().get("player-1");

        assertFalse(checkpoints.claimIfNext(game, robot));
        assertEquals(1, game.getNextCheckpointFor("player-1"));
        assertEquals(List.of(), game.getCompletedCheckpointsFor("player-1"));
    }

    @Test
    void cannotClaimTheSameCheckpointTwice() {
        ActiveGame game = gameWithCheckpoints();
        game.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        Robot robot = game.getRobots().get("player-1");

        assertTrue(checkpoints.claimIfNext(game, robot));
        assertFalse(checkpoints.claimIfNext(game, robot));
        assertEquals(2, game.getNextCheckpointFor("player-1"));
        assertEquals(List.of(1), game.getCompletedCheckpointsFor("player-1"));
    }

    @Test
    void allowsCheckpointTwoAfterCheckpointOne() {
        ActiveGame game = gameWithCheckpoints();
        game.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        Robot robot = game.getRobots().get("player-1");

        assertTrue(checkpoints.claimIfNext(game, robot));
        robot.moveForward(game.getBoard(), 1);

        assertTrue(checkpoints.claimIfNext(game, robot));
        assertEquals(3, game.getNextCheckpointFor("player-1"));
        assertEquals(List.of(1, 2), game.getCompletedCheckpointsFor("player-1"));
        assertTrue(game.hasWinner());
        assertEquals("player-1", game.getWinnerPlayerId());
    }

    @Test
    void firstPlayerToClaimTheFinalCheckpointRemainsTheWinner() {
        ActiveGame game = gameWithCheckpoints();
        game.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        game.addPlayer("player-2", new Position(1, 1), Direction.EAST);
        Robot first = game.getRobots().get("player-1");
        Robot second = game.getRobots().get("player-2");

        assertTrue(checkpoints.claimIfNext(game, first));
        first.moveForward(game.getBoard(), 1);
        assertTrue(checkpoints.claimIfNext(game, first));

        assertFalse(checkpoints.claimIfNext(game, second));
        assertEquals("player-1", game.getWinnerPlayerId());
    }

    @Test
    void activationCanStopAfterFinalCheckpointIsClaimed() {
        GameBoard board = new GameBoard(5, 1, List.of(Tile.checkpoint(1, 0, 1)), List.of());
        ActiveGame game = new ActiveGame(board);
        game.addPlayer("player-1", new Position(0, 0), Direction.EAST);
        Robot robot = game.getRobots().get("player-1");

        new MovementResolver().resolveRound(
                board,
                Map.of(robot, List.of(
                        com.example.demo.model.CardType.MOVE_1,
                        com.example.demo.model.CardType.MOVE_1,
                        com.example.demo.model.CardType.MOVE_1,
                        com.example.demo.model.CardType.MOVE_1,
                        com.example.demo.model.CardType.MOVE_1)),
                (registerNumber, phase, cardsPlayed) -> {
                    if (phase == ResolutionPhase.GEAR) {
                        checkpoints.claimForAll(game);
                    }
                },
                () -> !game.hasWinner());

        assertEquals(new Position(1, 0), robot.getPosition());
        assertEquals("player-1", game.getWinnerPlayerId());
    }

    @Test
    void robotAddedDirectlyCanClaimCheckpoints() {
        ActiveGame game = gameWithCheckpoints();
        Robot robot = new Robot("bot", new Position(1, 1), Direction.EAST);
        game.addRobot(robot);

        assertTrue(checkpoints.claimIfNext(game, robot));
        assertEquals(List.of(1), game.getCompletedCheckpointsFor("bot"));
    }
}
