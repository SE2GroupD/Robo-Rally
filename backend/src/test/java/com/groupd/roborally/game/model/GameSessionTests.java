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

    private static final List<Card> PROGRAM = List.of(
            Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1);

    private final GameSession session = new GameSession(new GameMap(5, 5, List.of(), List.of()));

    @Test
    void rejectsDraftsWithTheWrongNumberOfRegisters() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        assertThrows(IllegalArgumentException.class, () -> session.setProgramDraft("a", List.of(Card.MOVE_1)));
        assertThrows(IllegalArgumentException.class, () -> session.setProgramDraft("a", null));
    }

    @Test
    void rejectsDraftUpdatesAfterTheProgramIsLocked() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        var mat = session.getPlayerMat("a");
        mat.drawCards(9);
        mat.discardRemainingHand(mat.getCurrentHand().subList(0, 5));
        assertThrows(IllegalStateException.class, () -> session.setProgramDraft("a", java.util.Arrays.asList(null, null, null, null, null)));
    }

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
    void rejectsAgainInTheFirstRegisterOfADraft() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        assertThrows(IllegalArgumentException.class,
                () -> session.setProgramDraft("a", java.util.Arrays.asList(Card.AGAIN, null, null, null, null)));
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
        RoundReplay resolution = new RoundReplay(1, List.of(), List.of(), List.of());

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

    private static PlayerMat matWithHandOfNineMoves() {
        PlayerMat mat = new PlayerMat(java.util.Collections.nCopies(9, Card.MOVE_1));
        mat.drawCards(9);
        return mat;
    }

    @Test
    void everyPlayerStartsWithZeroFilledRegisters() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(1, 0), Direction.EAST);

        assertEquals(java.util.Map.of("a", 0, "b", 0), session.getRegisterCounts());
    }

    @Test
    void registerCountsFollowWhatEachPlayerReports() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(1, 0), Direction.EAST);

        session.setRegisterProgress("a", 3);
        session.setRegisterProgress("b", 1);
        assertEquals(java.util.Map.of("a", 3, "b", 1), session.getRegisterCounts());

        session.setRegisterProgress("a", 2);
        session.setRegisterProgress("b", 0);
        assertEquals(java.util.Map.of("a", 2, "b", 0), session.getRegisterCounts());
    }

    @Test
    void registerCountsKeepJoinOrder() {
        session.addPlayer("b", new Position(0, 0), Direction.EAST);
        session.addPlayer("a", new Position(1, 0), Direction.EAST);

        assertEquals(List.of("b", "a"), List.copyOf(session.getRegisterCounts().keySet()));
    }

    @Test
    void registerCountsAreReadOnly() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);

        assertThrows(UnsupportedOperationException.class, () -> session.getRegisterCounts().put("a", 5));
    }

    @Test
    void aCountOutsideZeroToFiveIsRejected() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);

        assertThrows(IllegalArgumentException.class, () -> session.setRegisterProgress("a", -1));
        assertThrows(IllegalArgumentException.class, () -> session.setRegisterProgress("a", 6));
        assertEquals(0, session.getRegisterProgress("a"));
        session.setRegisterProgress("a", 5);
        assertEquals(5, session.getRegisterProgress("a"));
    }

    @Test
    void anUnknownPlayerCannotReportProgress() {
        assertThrows(IllegalStateException.class, () -> session.setRegisterProgress("ghost", 2));
    }

    @Test
    void aSubmittedProgramCountsAsFiveWhateverWasReportedBefore() {
        PlayerMat mat = matWithHandOfNineMoves();
        session.addPlayer("a", new Position(0, 0), Direction.EAST, mat);
        session.setRegisterProgress("a", 2);

        mat.discardRemainingHand(PROGRAM);
        session.submitRegisters("a", PROGRAM);

        assertEquals(5, session.getRegisterCounts().get("a"));
        assertEquals(0, session.getRegisterProgress("a"));
    }

    @Test
    void aProgramFilledInForAPlayerAlsoCountsAsFive() {
        PlayerMat mat = matWithHandOfNineMoves();
        session.addPlayer("a", new Position(0, 0), Direction.EAST, mat);
        session.addPlayer("b", new Position(1, 0), Direction.EAST);

        mat.discardRemainingHand(PROGRAM);

        assertEquals(java.util.Map.of("a", 5, "b", 0), session.getRegisterCounts());
    }

    @Test
    void everyPlayerStartsTheNextRoundAtZero() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(1, 0), Direction.EAST);
        session.setRegisterProgress("a", 4);
        session.setRegisterProgress("b", 5);

        session.finishRound(new RoundReplay(1, List.of(), List.of(), List.of()));

        assertEquals(java.util.Map.of("a", 0, "b", 0), session.getRegisterCounts());
        assertEquals(2, session.getRound());
    }

    @Test
    void aRemovedPlayerNoLongerHasACount() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(1, 0), Direction.EAST);
        session.setRegisterProgress("b", 3);

        session.removePlayer("b");

        assertEquals(java.util.Map.of("a", 0), session.getRegisterCounts());
        assertEquals(0, session.getRegisterProgress("b"));
    }
}
