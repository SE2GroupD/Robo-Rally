package com.example.demo.game;

import com.example.demo.model.Tile;
import com.example.demo.model.layout.BoardKind;
import com.example.demo.model.layout.MapLayout;
import com.example.demo.model.layout.PlacedBoard;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MapLayoutValidatorEdgeCaseTests {

    private static PlacedBoard board(String id, BoardKind kind, int x, int y, Tile... tiles) {
        return new PlacedBoard(id, kind, x, y, 0, List.of(tiles));
    }

    @Test
    void startBoardMayBeListedAfterTheGameBoards() {
        var layout = new MapLayout(List.of(
                board("g1", BoardKind.GAME, 3, 0),
                board("g2", BoardKind.GAME, 13, 0),
                board("s", BoardKind.START, 0, 0)));

        assertEquals(List.of(), MapLayoutValidator.validate(layout));
    }

    @Test
    void startListedLastStillOnlyConnectsAlongItsExit() {
        var layout = new MapLayout(List.of(
                board("g", BoardKind.GAME, -10, 0),
                board("s", BoardKind.START, 0, 0)));

        assertTrue(MapLayoutValidator.validate(layout).contains("The start board can connect only along its exit edge."));
    }

    @Test
    void boardIdsMustBePresentAndNonBlank() {
        for (String id : new String[] {null, " "}) {
            var layout = new MapLayout(List.of(board("s", BoardKind.START, 0, 0), board(id, BoardKind.GAME, 3, 0)));

            assertTrue(MapLayoutValidator.validate(layout).contains("Board IDs must be nonempty and unique."));
        }
    }

    @Test
    void tilesMustLieInsideTheTenRowBoard() {
        for (Tile tile : List.of(Tile.blank(0, -1), Tile.blank(0, 10), Tile.blank(10, 0))) {
            var layout = new MapLayout(List.of(board("s", BoardKind.START, 0, 0), board("g", BoardKind.GAME, 3, 0, tile)));

            assertEquals(List.of("Board g has an invalid or duplicate tile position."), MapLayoutValidator.validate(layout));
        }
    }
}
