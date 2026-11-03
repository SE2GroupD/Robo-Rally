package com.example.demo.game;

import com.example.demo.dto.TurnResolutionDto;
import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.Position;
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

    private final GameSession session = new GameSession(new GameBoard(5, 5, List.of(), List.of()));

    @Test
    void submittedRegistersCannotBeChangedThroughTheCallerList() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        var input = new java.util.ArrayList<>(PROGRAM);
        session.submitRegisters("a", input);
        input.clear();
        assertEquals(PROGRAM, session.buildResolutionInput().values().iterator().next());
    }

    @Test
    void removingPlayerClearsReadiness() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.setPlayerReady("a", true);
        session.removePlayer("a");
        var readiness = (java.util.Map<?, ?>)
                org.springframework.test.util.ReflectionTestUtils.getField(session, "readyPlayers");
        assertFalse(readiness.containsKey("a"));
    }

    @Test
    void newSessionStartsInRoundOneWithoutPlayers() {
        assertEquals(1, session.getRound());
        assertNull(session.getLastResolution());
        assertTrue(session.getRobots().isEmpty());
        assertFalse(session.allPlayersHaveSubmitted());
    }

    @Test
    void robotsAreExposedReadOnlyInJoinOrder() {
        session.addPlayer("b", new Position(0, 0), Direction.EAST);
        session.addPlayer("a", new Position(1, 0), Direction.SOUTH);

        assertEquals(List.of("b", "a"), List.copyOf(session.getRobots().keySet()));
        assertThrows(UnsupportedOperationException.class, () -> session.getRobots().remove("a"));
    }

    @Test
    void unknownPlayersAreRejected() {
        assertThrows(IllegalStateException.class, () -> session.getDeck("ghost"));
        assertThrows(IllegalStateException.class, () -> session.submitRegisters("ghost", PROGRAM));
        assertThrows(IllegalStateException.class, () -> session.getNextCheckpointFor("ghost"));
        assertThrows(IllegalStateException.class, () -> session.getCompletedCheckpointsFor("ghost"));
        assertThrows(IllegalStateException.class, () -> session.setPlayerReady("ghost", true));
        assertThrows(IllegalStateException.class,
                () -> session.claimCheckpointIfNext(new Robot("ghost", new Position(0, 0), Direction.NORTH)));
    }

    @Test
    void roundIsReadyOnlyWhenEveryRobotHasSubmitted() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(0, 1), Direction.EAST);

        session.submitRegisters("a", PROGRAM);
        assertFalse(session.allPlayersHaveSubmitted());
        assertEquals(List.of("a"), session.buildResolutionInput().keySet().stream().map(Robot::getPlayerId).toList());

        session.submitRegisters("b", PROGRAM);
        assertTrue(session.allPlayersHaveSubmitted());
        assertEquals(List.of("a", "b"), session.buildResolutionInput().keySet().stream().map(Robot::getPlayerId).toList());
        assertEquals(PROGRAM, session.buildResolutionInput().values().iterator().next());
    }

    @Test
    void removingThePlayerBeingWaitedOnCompletesTheRound() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(0, 1), Direction.EAST);
        session.submitRegisters("a", PROGRAM);

        session.removePlayer("b");

        assertTrue(session.allPlayersHaveSubmitted());
        assertFalse(session.getRobots().containsKey("b"));
        assertThrows(IllegalStateException.class, () -> session.getDeck("b"));
        assertThrows(IllegalStateException.class, () -> session.getNextCheckpointFor("b"));
    }

    @Test
    void finishingARoundAdvancesItAndClearsSubmissions() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.submitRegisters("a", PROGRAM);
        session.setPlayerReady("a", true);
        TurnResolutionDto resolution = new TurnResolutionDto(1, List.of(), List.of());

        session.finishRound(resolution);

        assertEquals(2, session.getRound());
        assertSame(resolution, session.getLastResolution());
        assertFalse(session.allPlayersHaveSubmitted());
        assertTrue(session.buildResolutionInput().isEmpty());
    }

    @Test
    void knownPlayersCanToggleReadiness() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);

        assertTrue(session.setPlayerReady("a", true));
        assertTrue(session.setPlayerReady("a", false));
    }
}
