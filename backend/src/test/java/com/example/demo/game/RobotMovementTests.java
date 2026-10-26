package com.example.demo.game;

import com.example.demo.model.Direction;
import com.example.demo.model.Position;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RobotMovementTests {

    @Test
    void turningCyclesThroughAllDirections() {
        Robot robot = new Robot("r", new Position(0, 0), Direction.NORTH);

        robot.turnRight();
        assertEquals(Direction.EAST, robot.getDirection());
        robot.uTurn();
        assertEquals(Direction.WEST, robot.getDirection());
        robot.turnLeft();
        assertEquals(Direction.SOUTH, robot.getDirection());
    }
}
