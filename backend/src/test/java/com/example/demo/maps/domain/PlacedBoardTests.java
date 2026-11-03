package com.example.demo.maps.domain;

import com.example.demo.game.domain.Direction;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** A start board's rotation decides which side the course lies on, and so which way the antenna faces. */
class PlacedBoardTests {

    private static PlacedBoard startRotated(int rotation) {
        return new PlacedBoard("start", BoardKind.START, 0, 0, rotation, List.of());
    }

    @Test
    void theCourseLiesOnTheSideTheRotationTurnsTheStartBoardTowards() {
        assertEquals(Direction.EAST, startRotated(0).courseDirection());
        assertEquals(Direction.SOUTH, startRotated(90).courseDirection());
        assertEquals(Direction.WEST, startRotated(180).courseDirection());
        assertEquals(Direction.NORTH, startRotated(270).courseDirection());
    }

    @Test
    void anInvalidRotationFailsInsteadOfGuessing() {
        assertThrows(IllegalStateException.class, () -> startRotated(45).courseDirection());
    }
}
