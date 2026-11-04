package com.groupd.roborally.game.model;

import com.groupd.roborally.game.service.engine.MovementResolver;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GameSessionCheckpointTest {

    private static GameSession sessionWithCheckpoints() {
        GameMap board = new GameMap(
                5,
                5,
                List.of(Tile.createCheckpoint(1, 1, 1), Tile.createCheckpoint(2, 1, 2), Tile.createCheckpoint(3, 3, 2)),
                List.of());
        return new GameSession(board);
    }

    @Test
    void verifyPlayerStartsNeedingFirstCheckpoint() {
        GameSession session = sessionWithCheckpoints();
        session.addPlayer("player-1", new Position(0, 0), Direction.EAST);

        assertEquals(1, session.getNextCheckpointFor("player-1"));
        assertEquals(List.of(), session.getCompletedCheckpointsFor("player-1"));
        assertFalse(session.hasWinner());
        assertNull(session.getWinnerPlayerId());
    }

    @Test
    void verifyCreditsTheNextRequiredCheckpoint() {
        GameSession session = sessionWithCheckpoints();
        session.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        Robot robot = session.getRobots().get("player-1");

        assertTrue(session.claimCheckpointIfNext(robot));
        assertEquals(2, session.getNextCheckpointFor("player-1"));
        assertEquals(List.of(1), session.getCompletedCheckpointsFor("player-1"));
    }

    @Test
    void verifyIgnoresLaterCheckpointBeforeEarlierOne() {
        GameSession session = sessionWithCheckpoints();
        session.addPlayer("player-1", new Position(3, 3), Direction.EAST);
        Robot robot = session.getRobots().get("player-1");

        assertFalse(session.claimCheckpointIfNext(robot));
        assertEquals(1, session.getNextCheckpointFor("player-1"));
        assertEquals(List.of(), session.getCompletedCheckpointsFor("player-1"));
    }

    @Test
    void cannotClaimTheSameCheckpointTwice() {
        GameSession session = sessionWithCheckpoints();
        session.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        Robot robot = session.getRobots().get("player-1");

        assertTrue(session.claimCheckpointIfNext(robot));
        assertFalse(session.claimCheckpointIfNext(robot));
        assertEquals(2, session.getNextCheckpointFor("player-1"));
        assertEquals(List.of(1), session.getCompletedCheckpointsFor("player-1"));
    }

    @Test
    void allowsCheckpointTwoAfterCheckpointOne() {
        GameSession session = sessionWithCheckpoints();
        session.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        Robot robot = session.getRobots().get("player-1");

        assertTrue(session.claimCheckpointIfNext(robot));
        robot.moveTo(new Position(2, 1));

        assertTrue(session.claimCheckpointIfNext(robot));
        assertEquals(3, session.getNextCheckpointFor("player-1"));
        assertEquals(List.of(1, 2), session.getCompletedCheckpointsFor("player-1"));
        assertTrue(session.hasWinner());
        assertEquals("player-1", session.getWinnerPlayerId());
    }

    @Test
    void verifyFirstPlayerToClaimTheFinalCheckpointRemainsTheWinner() {
        GameSession session = sessionWithCheckpoints();
        session.addPlayer("player-1", new Position(1, 1), Direction.EAST);
        session.addPlayer("player-2", new Position(1, 1), Direction.EAST);
        Robot first = session.getRobots().get("player-1");
        Robot second = session.getRobots().get("player-2");

        assertTrue(session.claimCheckpointIfNext(first));
        first.moveTo(new Position(2, 1));
        assertTrue(session.claimCheckpointIfNext(first));

        assertFalse(session.claimCheckpointIfNext(second));
        assertEquals("player-1", session.getWinnerPlayerId());
    }

    @Test
    void verifyActivationCanStopAfterFinalCheckpointIsClaimed() {
        GameMap board = new GameMap(5, 1, List.of(Tile.createCheckpoint(1, 0, 1)), List.of());
        GameSession session = new GameSession(board);
        session.addPlayer("player-1", new Position(0, 0), Direction.EAST);
        Robot robot = session.getRobots().get("player-1");

        new MovementResolver().resolveRound(
                board,
                Map.of(robot, List.of(
                        CardType.MOVE_1,
                        CardType.MOVE_1,
                        CardType.MOVE_1,
                        CardType.MOVE_1,
                        CardType.MOVE_1)),
                (registerNumber, phase, cardsPlayed) -> {
                    if (phase == ActivationStep.GEAR) {
                        session.claimCheckpointsForRobots();
                    }
                },
                () -> !session.hasWinner());

        assertEquals(new Position(1, 0), robot.getPosition());
        assertEquals("player-1", session.getWinnerPlayerId());
    }
}
