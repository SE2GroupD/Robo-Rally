package com.example.demo.game;

import com.example.demo.model.Direction;
import com.example.demo.model.Position;
import com.example.demo.model.PriorityAntenna;
import com.example.demo.service.MapLayoutService;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

/** US65: every map has the priority antenna in the same fixed position and facing direction on the start board. */
class PriorityAntennaMapTests {

    @Test
    void everyCourseHasTheAntennaInTheSameSpotFacingTheCourse() {
        var layouts = new MapLayoutService().getLayouts();
        assertFalse(layouts.isEmpty());

        for (var layout : layouts) {
            assertEquals(Optional.of(new PriorityAntenna(new Position(0, 4), Direction.EAST)),
                    GameBoard.training(layout).getAntenna(), layout.id());
        }
    }
}
