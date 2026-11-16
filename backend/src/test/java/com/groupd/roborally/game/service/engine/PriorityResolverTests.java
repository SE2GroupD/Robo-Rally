package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.PriorityAntenna;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * The robot closest to the antenna goes first. Ties are broken by a line that
 * starts straight out of the dish and sweeps clockwise.
 */
class PriorityResolverTests {

    private static Robot robot(String id, int x, int y) {
        // A robot's own facing never affects priority.
        return new Robot(id, new Position(x, y), Direction.NORTH);
    }

    private static PriorityAntenna antenna(int x, int y, Direction facing) {
        return new PriorityAntenna(new Position(x, y), facing);
    }

    @Test
    void verifyTheRobotClosestToTheAntennaGoesFirst() {
        Robot far = robot("far", 5, 4);
        Robot near = robot("near", 2, 4);

        List<Robot> order = PriorityResolver.calculateTurnOrder(antenna(0, 4, Direction.EAST), List.of(far, near));

        assertEquals(List.of(near, far), order);
    }

    @Test
    void verifyDistanceIsCountedAlongRowsAndColumnsNotDiagonally() {
        // Straight down: 3 spaces. Diagonal: 2 + 2 = 4 spaces, although only ~2.83 as the crow flies.
        // The diagonal robot also comes earlier in the clockwise sweep (45 vs 90 degrees),
        // so only counting along rows and columns puts the straight one first.
        Robot straight = robot("straight", 0, 3);
        Robot diagonal = robot("diagonal", 2, 2);

        List<Robot> order = PriorityResolver.calculateTurnOrder(antenna(0, 0, Direction.EAST), List.of(diagonal, straight));

        assertEquals(List.of(straight, diagonal), order);
    }

    @Test
    void verifyTiesAreBrokenClockwiseFromTheDish() {
        // All three are 2 spaces away. The line starts straight out of the dish (east) and turns clockwise.
        Robot ahead = robot("ahead", 2, 4);
        Robot southEast = robot("south-east", 1, 5);
        Robot northEast = robot("north-east", 1, 3);

        List<Robot> order = PriorityResolver.calculateTurnOrder(antenna(0, 4, Direction.EAST),
                List.of(northEast, southEast, ahead));

        assertEquals(List.of(ahead, southEast, northEast), order);
    }

    @Test
    void verifyTheSweepGoesAllTheWayRoundBeforeReachingTheRobotJustAntiClockwise() {
        // Four neighbours at distance 1. Clockwise from east on our board (y grows down): east, south, west, north.
        Robot east = robot("east", 3, 2);
        Robot south = robot("south", 2, 3);
        Robot west = robot("west", 1, 2);
        Robot north = robot("north", 2, 1);

        List<Robot> order = PriorityResolver.calculateTurnOrder(antenna(2, 2, Direction.EAST),
                List.of(north, west, south, east));

        assertEquals(List.of(east, south, west, north), order);
    }

    @Test
    void verifyTheFacingDecidesWhereTheSweepStarts() {
        // Same four robots, but the dish points south: the sweep starts there instead.
        Robot east = robot("east", 3, 2);
        Robot south = robot("south", 2, 3);
        Robot west = robot("west", 1, 2);
        Robot north = robot("north", 2, 1);

        List<Robot> order = PriorityResolver.calculateTurnOrder(antenna(2, 2, Direction.SOUTH),
                List.of(east, south, west, north));

        assertEquals(List.of(south, west, north, east), order);
    }

    @Test
    void verifyTheAngleIsMeasuredClockwiseFromStraightOutOfTheDish() {
        PriorityAntenna facingEast = antenna(0, 0, Direction.EAST);

        assertEquals(0, PriorityResolver.calculateClockwiseAngle(facingEast, new Position(1, 0)), 1e-9);
        assertEquals(Math.PI / 2, PriorityResolver.calculateClockwiseAngle(facingEast, new Position(0, 1)), 1e-9);
        assertEquals(3 * Math.PI / 2, PriorityResolver.calculateClockwiseAngle(facingEast, new Position(0, -1)), 1e-9);
    }

    @Test
    void verifyTheRobotsPassedInAreNotReordered() {
        Robot far = robot("far", 5, 4);
        Robot near = robot("near", 2, 4);
        List<Robot> input = new ArrayList<>(List.of(far, near));

        PriorityResolver.calculateTurnOrder(antenna(0, 4, Direction.EAST), input);

        assertEquals(List.of(far, near), input);
    }
}
