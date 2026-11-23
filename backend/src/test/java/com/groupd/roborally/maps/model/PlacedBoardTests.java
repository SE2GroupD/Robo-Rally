package com.groupd.roborally.maps.model;

import com.groupd.roborally.game.model.Direction;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** A start board's rotation decides which side the map lies on, and so which way the antenna faces. */
class PlacedBoardTests {

    private static PlacedBoard startRotated(int rotation) {
        return new PlacedBoard("start", BoardKind.START, 0, 0, rotation, List.of());
    }

    @Test
    void verifyTheMapLiesOnTheSideTheRotationTurnsTheStartBoardTowards() {
        assertEquals(Direction.EAST, startRotated(0).getMapDirection());
        assertEquals(Direction.SOUTH, startRotated(90).getMapDirection());
        assertEquals(Direction.WEST, startRotated(180).getMapDirection());
        assertEquals(Direction.NORTH, startRotated(270).getMapDirection());
    }

    @Test
    void verifyAnInvalidRotationFailsInsteadOfGuessing() {
        assertThrows(IllegalStateException.class, () -> startRotated(45).getMapDirection());
    }
}
