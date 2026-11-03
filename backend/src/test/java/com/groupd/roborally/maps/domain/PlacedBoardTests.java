package com.groupd.roborally.maps.domain;

import com.groupd.roborally.game.domain.Direction;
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
    void verifyTheCourseLiesOnTheSideTheRotationTurnsTheStartBoardTowards() {
        assertEquals(Direction.EAST, startRotated(0).getCourseDirection());
        assertEquals(Direction.SOUTH, startRotated(90).getCourseDirection());
        assertEquals(Direction.WEST, startRotated(180).getCourseDirection());
        assertEquals(Direction.NORTH, startRotated(270).getCourseDirection());
    }

    @Test
    void verifyAnInvalidRotationFailsInsteadOfGuessing() {
        assertThrows(IllegalStateException.class, () -> startRotated(45).getCourseDirection());
    }
}
