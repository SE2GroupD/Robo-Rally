package com.groupd.roborally.game.model;

import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

/** US65: every map has the priority antenna in the same fixed local position, facing out of the start board. */
class PriorityAntennaMapTests {

    @Test
    void verifyEveryCourseHasTheAntennaInTheSameSpotFacingTheCourse() {
        var layouts = new DefaultMapLayoutService().getLayouts();
        assertFalse(layouts.isEmpty());

        for (var layout : layouts) {
            var start = layout.boards().stream().filter(board -> board.kind() == com.groupd.roborally.maps.model.BoardKind.START)
                    .findFirst().orElseThrow();
            Position local = switch (start.rotation()) {
                case 90 -> new Position(5, 0);
                case 180 -> new Position(2, 5);
                case 270 -> new Position(4, 2);
                default -> new Position(0, 4);
            };
            var expected = new PriorityAntenna(
                    new Position(start.x() + local.x(), start.y() + local.y()), start.getMapDirection());

            assertEquals(Optional.of(expected),
                    GameMap.createFromLayout(layout).getAntenna(), layout.mapId());
        }
    }
}
