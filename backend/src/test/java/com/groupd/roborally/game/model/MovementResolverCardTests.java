package com.groupd.roborally.game.model;

import com.groupd.roborally.game.service.engine.MovementResolver;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Turn cards, gears, short programs and the callback-free overload. */
class MovementResolverCardTests {

    private final MovementResolver resolver = new MovementResolver();
    private final GameMap openBoard = new GameMap(5, 5, List.of(), List.of());

    private static List<CardType> createProgram(CardType first) {
        return List.of(first, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP);
    }

    private Robot runOne(GameMap board, Direction facing, List<CardType> registers) {
        Robot robot = new Robot("r", new Position(2, 2), facing);
        resolver.resolveRound(board, Map.of(robot, registers), null);
        return robot;
    }

    @Test
    void turnCardsRotateTheRobotInPlace() {
        assertEquals(Direction.WEST, runOne(openBoard, Direction.NORTH, createProgram(CardType.TURN_LEFT)).getDirection());
        assertEquals(Direction.EAST, runOne(openBoard, Direction.NORTH, createProgram(CardType.TURN_RIGHT)).getDirection());
        assertEquals(Direction.SOUTH, runOne(openBoard, Direction.NORTH, createProgram(CardType.U_TURN)).getDirection());
        assertEquals(new Position(2, 2), runOne(openBoard, Direction.NORTH, createProgram(CardType.U_TURN)).getPosition());
    }

    @Test
    void verifyAgainRepeatsATurn() {
        Robot robot = runOne(openBoard, Direction.NORTH, List.of(
                CardType.TURN_RIGHT, CardType.AGAIN, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP));

        assertEquals(Direction.SOUTH, robot.getDirection());
    }

    @Test
    void verifyGearsTurnRobotsEachRegister() {
        GameMap clockwise = new GameMap(5, 5, List.of(Tile.createGearTile(2, 2, GearRotation.CLOCKWISE)), List.of());
        GameMap counter = new GameMap(5, 5, List.of(Tile.createGearTile(2, 2, GearRotation.COUNTERCLOCKWISE)), List.of());

        // Five registers: four quarter turns bring the robot back, the fifth turns it once more.
        assertEquals(Direction.EAST, runOne(clockwise, Direction.NORTH, createProgram(CardType.POWER_UP)).getDirection());
        assertEquals(Direction.WEST, runOne(counter, Direction.NORTH, createProgram(CardType.POWER_UP)).getDirection());
    }

    @Test
    void verifyRobotsWithShortProgramsSitOutTheMissingRegisters() {
        Robot robot = runOne(openBoard, Direction.EAST, List.of(CardType.MOVE_1, CardType.MOVE_1));

        assertEquals(new Position(4, 2), robot.getPosition());
    }

    @Test
    void verifyCardsPlayedAreReportedOnlyForRobotsWithACardInThatRegister() {
        Robot full = new Robot("full", new Position(0, 0), Direction.SOUTH);
        Robot shortProgram = new Robot("short", new Position(4, 0), Direction.SOUTH);
        Map<Robot, List<CardType>> programs = new LinkedHashMap<>();
        programs.put(full, createProgram(CardType.MOVE_1));
        programs.put(shortProgram, List.of(CardType.BACK_UP));
        List<Integer> cardCounts = new ArrayList<>();

        resolver.resolveRound(openBoard, programs, (register, phase, played) -> {
            if (phase == ActivationStep.CARD) cardCounts.add(played.size());
        });

        assertEquals(List.of(2, 1, 1, 1, 1), cardCounts);
        assertEquals(new Position(4, 0), shortProgram.getPosition()); // backing up into the edge does nothing
        assertEquals(new Position(0, 1), full.getPosition());
    }
}
