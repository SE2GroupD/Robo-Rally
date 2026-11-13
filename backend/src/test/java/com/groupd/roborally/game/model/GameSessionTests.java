package com.groupd.roborally.game.model;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GameSessionTests {

    private static final List<CardType> PROGRAM = List.of(
            CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1);

    private final GameSession session = new GameSession(new GameMap(5, 5, List.of(), List.of()));

    @Test
    void submittedRegistersCannotBeChangedThroughTheCallerList() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        var input = new java.util.ArrayList<>(PROGRAM);
        session.submitRegisters("a", input);
        input.clear();
        assertEquals(PROGRAM, session.buildResolutionInput().values().iterator().next());
    }

    @Test
    void verifyRemovingPlayerClearsReadiness() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.setPlayerReady("a", true);
        session.removePlayer("a");
        var readiness = (java.util.Map<?, ?>)
                org.springframework.test.util.ReflectionTestUtils.getField(session, "readyPlayers");
        assertFalse(readiness.containsKey("a"));
    }

    @Test
    void verifyNewSessionStartsInRoundOneWithoutPlayers() {
        assertEquals(1, session.getRound());
        assertNull(session.getLastResolution());
        assertTrue(session.getRobots().isEmpty());
        assertFalse(session.haveAllPlayersSubmitted());
    }

    @Test
    void verifyRobotsAreExposedReadOnlyInJoinOrder() {
        session.addPlayer("b", new Position(0, 0), Direction.EAST);
        session.addPlayer("a", new Position(1, 0), Direction.SOUTH);

        assertEquals(List.of("b", "a"), List.copyOf(session.getRobots().keySet()));
        assertThrows(UnsupportedOperationException.class, () -> session.getRobots().remove("a"));
    }

    @Test
    void verifyUnknownPlayersAreRejected() {
        assertThrows(IllegalStateException.class, () -> session.getPlayerMat("ghost"));
        assertThrows(IllegalStateException.class, () -> session.submitRegisters("ghost", PROGRAM));
        assertThrows(IllegalStateException.class, () -> session.getNextCheckpointFor("ghost"));
        assertThrows(IllegalStateException.class, () -> session.getCompletedCheckpointsFor("ghost"));
        assertThrows(IllegalStateException.class, () -> session.setPlayerReady("ghost", true));
        assertThrows(IllegalStateException.class,
                () -> session.claimCheckpointIfNext(new Robot("ghost", new Position(0, 0), Direction.NORTH)));
    }

    @Test
    void verifyRoundIsReadyOnlyWhenEveryRobotHasSubmitted() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(0, 1), Direction.EAST);

        session.submitRegisters("a", PROGRAM);
        assertFalse(session.haveAllPlayersSubmitted());
        assertEquals(List.of("a"), session.buildResolutionInput().keySet().stream().map(Robot::getPlayerId).toList());

        session.submitRegisters("b", PROGRAM);
        assertTrue(session.haveAllPlayersSubmitted());
        assertEquals(List.of("a", "b"), session.buildResolutionInput().keySet().stream().map(Robot::getPlayerId).toList());
        assertEquals(PROGRAM, session.buildResolutionInput().values().iterator().next());
    }

    @Test
    void verifyRemovingThePlayerBeingWaitedOnCompletesTheRound() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(0, 1), Direction.EAST);
        session.submitRegisters("a", PROGRAM);

        session.removePlayer("b");

        assertTrue(session.haveAllPlayersSubmitted());
        assertFalse(session.getRobots().containsKey("b"));
        assertThrows(IllegalStateException.class, () -> session.getPlayerMat("b"));
        assertThrows(IllegalStateException.class, () -> session.getNextCheckpointFor("b"));
    }

    @Test
    void finishingARoundAdvancesItAndClearsSubmissions() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.submitRegisters("a", PROGRAM);
        session.setPlayerReady("a", true);
        RoundReplay resolution = new RoundReplay(1, List.of(), List.of());

        session.finishRound(resolution);

        assertEquals(2, session.getRound());
        assertSame(resolution, session.getLastResolution());
        assertEquals(List.of(resolution), session.getReplayHistory());
        assertFalse(session.haveAllPlayersSubmitted());
        assertTrue(session.buildResolutionInput().isEmpty());
    }

    @Test
    void verifyKnownPlayersCanToggleReadiness() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);

        assertTrue(session.setPlayerReady("a", true));
        assertTrue(session.setPlayerReady("a", false));
    }
}
