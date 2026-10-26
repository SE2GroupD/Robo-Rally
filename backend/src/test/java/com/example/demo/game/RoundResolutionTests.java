package com.example.demo.game;

import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.Position;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Weasel Routine: the round stops at its register until its player picks a turn. */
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
    void everyoneWithAWeaselInTheSameRegisterIsWaitedOn() {
        RoundResolution round = round(
                program(CardType.WEASEL_ROUTINE), program(CardType.WEASEL_ROUTINE));

        advance(round);
        round.choose(other, CardType.TURN_LEFT);
        advance(round);

        assertEquals(List.of(weasel), round.waitingFor());
        assertEquals(Direction.EAST, other.getDirection());
    }

    @Test
    void onlyAWaitingPlayerCanChooseAndOnlyATurn() {
        RoundResolution round = round(program(CardType.WEASEL_ROUTINE), program(CardType.POWER_UP));
        advance(round);

        var notWaiting = assertThrows(IllegalStateException.class, () -> round.choose(other, CardType.TURN_LEFT));
        assertEquals("There is no choice to make right now.", notWaiting.getMessage());
        var notATurn = assertThrows(IllegalArgumentException.class, () -> round.choose(weasel, CardType.MOVE_3));
        assertEquals("Weasel Routine can only turn left, turn right or U-turn.", notATurn.getMessage());
        assertThrows(IllegalArgumentException.class, () -> round.choose(weasel, null));
        assertEquals(List.of(weasel), round.waitingFor());
    }

    @Test
    void defaultsTurnLeftForAnyoneStillChoosing() {
        RoundResolution round = round(program(CardType.WEASEL_ROUTINE), program(CardType.POWER_UP));
        advance(round);

        round.chooseDefaults();
        advance(round);

        assertTrue(round.isFinished());
        assertEquals(Direction.NORTH, weasel.getDirection());
    }

    @Test
    void resolvingAWholeRoundAtOnceUsesTheDefaultChoice() {
        resolver.resolveRound(openBoard, Map.of(weasel, program(CardType.MOVE_1, CardType.WEASEL_ROUTINE, CardType.MOVE_1)), null);

        assertEquals(Direction.NORTH, weasel.getDirection());
        assertEquals(new Position(2, 0), weasel.getPosition());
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
}
