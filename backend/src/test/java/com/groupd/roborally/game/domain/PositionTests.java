package com.groupd.roborally.game.domain;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Distance on the board is counted in spaces along rows and columns, never diagonally. */
class PositionTests {

    @Test
    void verifyDistanceAddsTheColumnsAndRowsBetweenTwoPositions() {
        assertEquals(5, new Position(0, 0).calculateManhattanDistanceTo(new Position(3, 2)));
    }

    @Test
    void verifyDistanceIsTheSameInBothDirections() {
        Position a = new Position(1, 7);
        Position b = new Position(4, 2);

        assertEquals(8, a.calculateManhattanDistanceTo(b));
        assertEquals(8, b.calculateManhattanDistanceTo(a));
    }

    @Test
    void verifyAPositionIsNoDistanceFromItself() {
        assertEquals(0, new Position(2, 3).calculateManhattanDistanceTo(new Position(2, 3)));
    }
}
