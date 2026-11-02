package com.example.demo.game;

import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.Position;
import com.example.demo.model.Tile;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Weasel and Sandbox Routine: the round stops at the robot's turn until its player picks an action. */
class RoundResolutionTests {

    private final MovementResolver resolver = new MovementResolver();
    private final GameBoard openBoard = new GameBoard(6, 6, List.of(), List.of());
    private final Robot weasel = new Robot("weasel", new Position(1, 1), Direction.EAST);
    private final Robot other = new Robot("other", new Position(1, 4), Direction.EAST);

    private RoundResolution round(List<CardType> weaselProgram, List<CardType> otherProgram) {
        Map<Robot, List<CardType>> programmed = new LinkedHashMap<>();
        programmed.put(weasel, weaselProgram);
        programmed.put(other, otherProgram);
        return new RoundResolution(programmed);
    }

    private static List<CardType> program(CardType... cards) {
        return List.of(cards);
    }

    private void advance(RoundResolution round) {
        resolver.advance(openBoard, round, null, () -> true);
    }

    @Test
    void theRoundStopsBeforeTheWeaselRegisterAndCarriesOnWithTheChosenTurn() {
        RoundResolution round = round(
                program(CardType.MOVE_1, CardType.WEASEL_ROUTINE, CardType.MOVE_1, CardType.AGAIN, CardType.POWER_UP),
                program(CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.POWER_UP, CardType.POWER_UP));

        advance(round);

        // Register 1 has resolved for everyone; register 2 waits on the weasel.
        assertFalse(round.isFinished());
        assertEquals(2, round.getNextRegister());
        assertEquals(List.of(weasel), round.waitingFor());
        assertEquals(new Position(2, 1), weasel.getPosition());
        assertEquals(new Position(2, 4), other.getPosition());

        round.choose(weasel, CardType.TURN_RIGHT);
        assertTrue(round.waitingFor().isEmpty());
        advance(round);

        assertTrue(round.isFinished());
        assertTrue(round.waitingFor().isEmpty());
        // TURN_RIGHT, MOVE_1 south, then AGAIN repeats the move (not the Weasel).
        assertEquals(Direction.SOUTH, weasel.getDirection());
        assertEquals(new Position(2, 3), weasel.getPosition());
        assertEquals(new Position(4, 4), other.getPosition());
    }

    @Test
    void againRightAfterAWeaselRepeatsTheChosenTurn() {
        RoundResolution round = round(
                program(CardType.WEASEL_ROUTINE, CardType.AGAIN),
                program(CardType.POWER_UP));

        advance(round);
        round.choose(weasel, CardType.U_TURN);
        advance(round);

        assertTrue(round.isFinished());
        assertEquals(Direction.EAST, weasel.getDirection());
    }

    @Test
    void robotsAheadInPriorityPlayFirstAndThoseBehindWaitForTheChoice() {
        // `other` comes first in priority order, so it plays before the stop.
        Map<Robot, List<CardType>> programmed = new LinkedHashMap<>();
        programmed.put(other, program(CardType.MOVE_1));
        programmed.put(weasel, program(CardType.WEASEL_ROUTINE));
        Robot behind = new Robot("behind", new Position(4, 1), Direction.EAST);
        programmed.put(behind, program(CardType.MOVE_1));
        RoundResolution round = new RoundResolution(programmed);
        List<String> phases = new ArrayList<>();
        MovementResolver.RegisterCallback record = (register, phase, played) ->
                phases.add(phase + " " + played.keySet().stream().map(Robot::getPlayerId).toList());

        resolver.advance(openBoard, round, record, () -> true);

        assertEquals(List.of(weasel), round.waitingFor());
        assertEquals(new Position(2, 4), other.getPosition());
        assertEquals(new Position(4, 1), behind.getPosition());
        assertEquals(List.of("CARD [other]"), phases);

        round.choose(weasel, CardType.TURN_LEFT);
        resolver.advance(openBoard, round, record, () -> true);

        assertEquals(Direction.NORTH, weasel.getDirection());
        assertEquals(new Position(5, 1), behind.getPosition());
        assertEquals("CARD [weasel, behind]", phases.get(1));
    }

    @Test
    void twoWeaselsInOneRegisterAreAskedOneAfterTheOther() {
        RoundResolution round = round(
                program(CardType.WEASEL_ROUTINE), program(CardType.WEASEL_ROUTINE));

        advance(round);
        assertEquals(List.of(weasel), round.waitingFor());
        round.choose(weasel, CardType.TURN_RIGHT);
        advance(round);

        assertEquals(List.of(other), round.waitingFor());
        assertEquals(Direction.SOUTH, weasel.getDirection());
        assertEquals(Direction.EAST, other.getDirection());
    }

    @Test
    void someoneAheadLeavingDuringTheStopDoesNotSkipAnyone() {
        Map<Robot, List<CardType>> programmed = new LinkedHashMap<>();
        programmed.put(other, program(CardType.MOVE_1));
        programmed.put(weasel, program(CardType.WEASEL_ROUTINE));
        RoundResolution round = new RoundResolution(programmed);
        advance(round);

        round.removeRobot(other);
        round.removeRobot(new Robot("stranger", new Position(0, 0), Direction.EAST));

        assertEquals(List.of(weasel), round.waitingFor());
    }

    @Test
    void onlyAWaitingPlayerCanChooseAndOnlyATurn() {
        RoundResolution round = round(program(CardType.WEASEL_ROUTINE), program(CardType.POWER_UP));
        advance(round);

        var notWaiting = assertThrows(IllegalStateException.class, () -> round.choose(other, CardType.TURN_LEFT));
        assertEquals("There is no choice to make right now.", notWaiting.getMessage());
        var notATurn = assertThrows(IllegalArgumentException.class, () -> round.choose(weasel, CardType.MOVE_3));
        assertEquals("WEASEL_ROUTINE can only become one of [TURN_LEFT, TURN_RIGHT, U_TURN].", notATurn.getMessage());
        assertThrows(IllegalArgumentException.class, () -> round.choose(weasel, null));
        assertEquals(List.of(weasel), round.waitingFor());
    }

    @Test
    void aSandboxRoutineWaitsForItsPlayerAndPerformsAnyOfItsSevenActions() {
        RoundResolution round = round(
                program(CardType.POWER_UP, CardType.SANDBOX_ROUTINE, CardType.AGAIN),
                program(CardType.POWER_UP, CardType.MOVE_1, CardType.POWER_UP));

        advance(round);
        assertEquals(List.of(weasel), round.waitingFor());
        assertEquals(CardType.SANDBOX_ROUTINE, round.cardToChoose(weasel));
        assertEquals(new Position(1, 1), weasel.getPosition());

        var notAnAction = assertThrows(IllegalArgumentException.class, () -> round.choose(weasel, CardType.POWER_UP));
        assertEquals("SANDBOX_ROUTINE can only become one of "
                + "[MOVE_1, MOVE_2, MOVE_3, BACK_UP, TURN_LEFT, TURN_RIGHT, U_TURN].", notAnAction.getMessage());
        round.choose(weasel, CardType.MOVE_2);
        advance(round);

        // MOVE_2, then AGAIN repeats the chosen move.
        assertTrue(round.isFinished());
        assertEquals(new Position(5, 1), weasel.getPosition());
        assertEquals(new Position(2, 4), other.getPosition());
    }

    @Test
    void aSandboxRoutineCanBackUp() {
        RoundResolution round = round(program(CardType.SANDBOX_ROUTINE), program(CardType.POWER_UP));

        advance(round);
        round.choose(weasel, CardType.BACK_UP);
        advance(round);

        assertEquals(new Position(0, 1), weasel.getPosition());
        assertEquals(Direction.EAST, weasel.getDirection());
    }

    @Test
    void resolvingAWholeRoundAtOnceRefusesARoundThatNeedsAChoice() {
        Map<Robot, List<CardType>> programmed = Map.of(weasel, program(CardType.MOVE_1, CardType.WEASEL_ROUTINE));

        var error = assertThrows(IllegalStateException.class, () -> resolver.resolveRound(openBoard, programmed, null));

        assertEquals("This round waits for a choice; resolve it with advance().", error.getMessage());
        assertEquals(new Position(2, 1), weasel.getPosition());
    }

    @Test
    void aPlayerWhoLeavesIsNoLongerWaitedOnOrMoved() {
        RoundResolution round = round(program(CardType.WEASEL_ROUTINE), program(CardType.MOVE_1));
        advance(round);

        round.removeRobot(weasel);
        advance(round);

        assertTrue(round.isFinished());
        assertEquals(Direction.EAST, weasel.getDirection());
        assertEquals(new Position(2, 4), other.getPosition());
    }

    @Test
    void aFinishedRoundWaitsOnNobody() {
        RoundResolution round = round(
                program(CardType.POWER_UP, CardType.WEASEL_ROUTINE), program(CardType.POWER_UP));

        resolver.advance(openBoard, round, null, () -> false);

        assertTrue(round.isFinished());
        assertTrue(round.waitingFor().isEmpty());
        assertNull(round.cardAt(other, 2));
    }

    // ---- turn order (priority antenna) ----

    @Test
    void theTurnOrderCanBeChangedBeforeAnyoneHasPlayed() {
        RoundResolution round = round(program(CardType.MOVE_1), program(CardType.MOVE_2));
        assertEquals(weasel, round.currentRobot());

        round.setTurnOrder(List.of(other, weasel));

        assertEquals(other, round.currentRobot());
        assertEquals(program(CardType.MOVE_2), round.getProgrammed().get(other)); // cards stay with their robot
    }

    @Test
    void theTurnOrderCannotChangeOnceSomeoneHasPlayedThisRegister() {
        RoundResolution round = round(program(CardType.MOVE_1), program(CardType.MOVE_1));
        round.robotDone();

        assertFalse(round.atRegisterStart());
        assertThrows(IllegalStateException.class, () -> round.setTurnOrder(List.of(other, weasel)));
    }

    @Test
    void theNewOrderMustHoldExactlyTheRobotsInTheRound() {
        RoundResolution round = round(program(CardType.MOVE_1), program(CardType.MOVE_1));
        Robot stranger = new Robot("stranger", new Position(0, 0), Direction.EAST);

        assertThrows(IllegalArgumentException.class, () -> round.setTurnOrder(List.of(weasel)));
        assertThrows(IllegalArgumentException.class, () -> round.setTurnOrder(List.of(weasel, weasel)));
        assertThrows(IllegalArgumentException.class, () -> round.setTurnOrder(List.of(weasel, stranger)));
    }

    @Test
    void aRegisterThatWaitsForAChoiceKeepsItsTurnOrderWhenItCarriesOn() {
        // Antenna at (0, 2). "near" is 1 space away and plays first; "chooser" is 3 away and plays Weasel.
        GameBoard board = new GameBoard(8, 6, List.of(Tile.antenna(0, 2)), List.of());
        Robot near = new Robot("near", new Position(1, 2), Direction.EAST);
        Robot chooser = new Robot("chooser", new Position(2, 3), Direction.EAST);
        Map<Robot, List<CardType>> programmed = new LinkedHashMap<>();
        programmed.put(chooser, program(CardType.WEASEL_ROUTINE));
        programmed.put(near, program(CardType.MOVE_3));
        RoundResolution round = new RoundResolution(programmed);

        resolver.advance(board, round, null, () -> true);

        // near has played and is now 4 spaces away, further than chooser (3).
        assertEquals(List.of(chooser), round.waitingFor());
        assertEquals(new Position(4, 2), near.getPosition());

        round.choose(chooser, CardType.TURN_RIGHT);
        resolver.advance(board, round, null, () -> true);

        // Re-sorting on resume would have handed the turn back to near (moving it again) and skipped chooser.
        assertTrue(round.isFinished());
        assertEquals(new Position(4, 2), near.getPosition());
        assertEquals(Direction.SOUTH, chooser.getDirection());
    }
}
