package com.groupd.roborally.maps.model;

import com.groupd.roborally.maps.validation.MapLayoutValidator;
import com.groupd.roborally.game.model.Tile;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MapLayoutValidatorEdgeCaseTests {

    private static PlacedBoard createBoard(String id, BoardKind kind, int x, int y, Tile... tiles) {
        return new PlacedBoard(id, kind, x, y, 0, List.of(tiles));
    }

    @Test
    void startBoardMayBeListedAfterTheGameBoards() {
        var layout = new MapLayout(List.of(
                createBoard("g1", BoardKind.GAME, 3, 0),
                createBoard("g2", BoardKind.GAME, 13, 0),
                createBoard("s", BoardKind.START, 0, 0)));

        assertEquals(List.of(), MapLayoutValidator.validate(layout));
    }

    @Test
    void startListedLastStillOnlyConnectsAlongItsExit() {
        var layout = new MapLayout(List.of(
                createBoard("g", BoardKind.GAME, -10, 0),
                createBoard("s", BoardKind.START, 0, 0)));

        assertTrue(MapLayoutValidator.validate(layout).contains("The start board can connect only along its exit edge."));
    }

    @Test
    void verifyBoardIdsMustBePresentAndNonBlank() {
        for (String id : new String[] {null, " "}) {
            var layout = new MapLayout(List.of(createBoard("s", BoardKind.START, 0, 0), createBoard(id, BoardKind.GAME, 3, 0)));

            assertTrue(MapLayoutValidator.validate(layout).contains("Board IDs must be nonempty and unique."));
        }
    }

    @Test
    void verifyTilesMustLieInsideTheTenRowBoard() {
        for (Tile tile : List.of(Tile.createBlank(0, -1), Tile.createBlank(0, 10), Tile.createBlank(10, 0))) {
            var layout = new MapLayout(List.of(createBoard("s", BoardKind.START, 0, 0), createBoard("g", BoardKind.GAME, 3, 0, tile)));

            assertEquals(List.of("Board g has an invalid or duplicate tile position."), MapLayoutValidator.validate(layout));
        }
    }
}
