package com.example.demo.game.domain;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Distance on the board is counted in spaces along rows and columns, never diagonally. */
class PositionTests {

    @Test
    void distanceAddsTheColumnsAndRowsBetweenTwoPositions() {
        assertEquals(5, new Position(0, 0).manhattanDistanceTo(new Position(3, 2)));
    }

    @Test
    void distanceIsTheSameInBothDirections() {
        Position a = new Position(1, 7);
        Position b = new Position(4, 2);

        assertEquals(8, a.manhattanDistanceTo(b));
        assertEquals(8, b.manhattanDistanceTo(a));
    }

    @Test
    void aPositionIsNoDistanceFromItself() {
        assertEquals(0, new Position(2, 3).manhattanDistanceTo(new Position(2, 3)));
    }
}
