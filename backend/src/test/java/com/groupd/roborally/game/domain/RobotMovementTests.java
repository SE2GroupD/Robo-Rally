package com.groupd.roborally.game.domain;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RobotMovementTests {

    @Test
    void turningCyclesThroughAllDirections() {
        Robot robot = new Robot("r", new Position(0, 0), Direction.NORTH);

        robot.turnRight();
        assertEquals(Direction.EAST, robot.getDirection());
        robot.turnAround();
        assertEquals(Direction.WEST, robot.getDirection());
        robot.turnLeft();
        assertEquals(Direction.SOUTH, robot.getDirection());
    }
}
