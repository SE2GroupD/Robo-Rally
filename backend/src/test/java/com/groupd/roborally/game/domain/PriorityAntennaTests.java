package com.groupd.roborally.game.domain;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PriorityAntennaTests {

    @Test
    void verifyAnAntennaKeepsItsPositionAndFacing() {
        PriorityAntenna antenna = new PriorityAntenna(new Position(0, 4), Direction.EAST);

        assertEquals(new Position(0, 4), antenna.position());
        assertEquals(Direction.EAST, antenna.facing());
    }

    @Test
    void verifyAnAntennaNeedsAPositionAndAFacing() {
        assertThrows(IllegalArgumentException.class, () -> new PriorityAntenna(null, Direction.EAST));
        assertThrows(IllegalArgumentException.class, () -> new PriorityAntenna(new Position(0, 4), null));
    }
}
