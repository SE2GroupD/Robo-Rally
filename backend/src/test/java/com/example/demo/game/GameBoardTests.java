package com.example.demo.game;

import com.example.demo.model.Conveyor;
import com.example.demo.model.Direction;
import com.example.demo.model.GearRotation;
import com.example.demo.model.Position;
import com.example.demo.model.PriorityAntenna;
import com.example.demo.model.PushPanel;
import com.example.demo.model.Tile;
import com.example.demo.model.Walls;
import com.example.demo.model.layout.BoardKind;
import com.example.demo.model.layout.MapLayout;
import com.example.demo.model.layout.PlacedBoard;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GameBoardTests {

    private static PlacedBoard start(int x, int y, int rotation, Tile... tiles) {
        return new PlacedBoard("start", BoardKind.START, x, y, rotation, List.of(tiles));
    }

    private static PlacedBoard game(int x, int y, int rotation, Tile... tiles) {
        return new PlacedBoard("game", BoardKind.GAME, x, y, rotation, List.of(tiles));
    }

    @Test
    void rejectsNonPositiveDimensions() {
        assertThrows(IllegalArgumentException.class, () -> new GameBoard(0, 5, List.of(), List.of()));
        assertThrows(IllegalArgumentException.class, () -> new GameBoard(5, -1, List.of(), List.of()));
    }

    @Test
    void spawnPositionsCanBeDerivedFromSpawnTiles() {
        GameBoard board = new GameBoard(4, 4, List.of(Tile.spawnPoint(0, 1), Tile.pit(2, 2), Tile.spawnPoint(0, 3)));

        assertEquals(List.of(new Position(0, 1), new Position(0, 3)), board.getSpawnPositions());
        assertEquals(4, board.getWidth());
        assertEquals(4, board.getHeight());
        assertNull(board.getLayout());
    }

    @Test
    void edgesBlockMovementInEveryDirection() {
        GameBoard board = new GameBoard(3, 3, List.of(), List.of());

        assertFalse(board.canMove(new Position(0, 1), Direction.WEST));
        assertFalse(board.canMove(new Position(2, 1), Direction.EAST));
        assertFalse(board.canMove(new Position(1, 0), Direction.NORTH));
        assertFalse(board.canMove(new Position(1, 2), Direction.SOUTH));
        assertTrue(board.canMove(new Position(1, 1), Direction.NORTH));
    }

    @Test
    void wallsBlockFromEitherSideOfTheEdge() {
        GameBoard board = new GameBoard(3, 3, List.of(
                Tile.withWalls(1, 1, new Walls(true, false, false, false)),
                Tile.withWalls(2, 2, new Walls(false, false, false, true))), List.of());

        assertFalse(board.canMove(new Position(1, 1), Direction.NORTH));
        assertFalse(board.canMove(new Position(1, 0), Direction.SOUTH));
        assertFalse(board.canMove(new Position(1, 2), Direction.EAST));
        assertFalse(board.canMove(new Position(2, 2), Direction.WEST));
        assertTrue(board.canMove(new Position(1, 1), Direction.EAST));
    }

    @Test
    void lookupsReturnTheFeatureOrNull() {
        Conveyor belt = new Conveyor(Direction.EAST);
        PushPanel panel = new PushPanel(Direction.SOUTH, List.of(2));
        GameBoard board = new GameBoard(4, 1, List.of(
                Tile.conveyorTile(0, 0, belt),
                Tile.pushPanelTile(1, 0, panel),
                Tile.gearTile(2, 0, GearRotation.COUNTERCLOCKWISE),
                Tile.checkpoint(3, 0, 4)), List.of());

        assertEquals(belt, board.conveyorAt(new Position(0, 0)));
        assertEquals(panel, board.pushPanelAt(new Position(1, 0)));
        assertEquals(GearRotation.COUNTERCLOCKWISE, board.gearAt(new Position(2, 0)));
        assertEquals(4, board.checkpointAt(new Position(3, 0)));
        assertEquals(4, board.finalCheckpointNumber());

        Position empty = new Position(9, 9);
        assertNull(board.conveyorAt(empty));
        assertNull(board.pushPanelAt(empty));
        assertNull(board.gearAt(empty));
        assertNull(board.checkpointAt(empty));
    }

    @Test
    void boardWithoutCheckpointsHasNoFinalCheckpoint() {
        assertEquals(0, new GameBoard(2, 2, List.of(Tile.pit(0, 0)), List.of()).finalCheckpointNumber());
    }

    @Test
    void trainingCompilesARectangularLayout() {
        MapLayout layout = new MapLayout("course", "Course", List.of(
                start(0, 0, 0, Tile.spawnPoint(1, 4), Tile.antenna(0, 4)),
                game(3, 0, 0, Tile.checkpoint(2, 3, 1), Tile.pit(5, 5))));

        GameBoard board = GameBoard.training(layout);

        assertSame(layout, board.getLayout());
        assertEquals(13, board.getWidth());
        assertEquals(10, board.getHeight());
        assertEquals(List.of(new Position(1, 4)), board.getSpawnPositions());
        assertEquals(1, board.checkpointAt(new Position(5, 3)));
        assertEquals(4, board.getSpecialTiles().size());
    }

    @Test
    void trainingRejectsRotatedNegativeNonRectangularAndSpawnlessLayouts() {
        for (MapLayout invalid : List.of(
                new MapLayout(List.of(start(0, 0, 0, Tile.spawnPoint(0, 0)), game(3, 0, 90))),
                new MapLayout(List.of(start(-3, 0, 0, Tile.spawnPoint(0, 0)), game(0, 0, 0))),
                new MapLayout(List.of(start(0, -10, 0, Tile.spawnPoint(0, 0)), game(3, -10, 0))),
                new MapLayout(List.of(start(0, 0, 0, Tile.spawnPoint(0, 0)), game(3, 5, 0))),
                new MapLayout(List.of(start(0, 0, 0), game(3, 0, 0))))) {
            assertThrows(IllegalArgumentException.class, () -> GameBoard.training(invalid));
        }
    }

    @Test
    void trainingRejectsLayoutsTheValidatorRejects() {
        assertThrows(IllegalArgumentException.class,
                () -> GameBoard.training(new MapLayout(List.of(game(0, 0, 0)))));
    }

    // ---- priority antenna ----

    @Test
    void theAntennaIsFoundOnItsTile() {
        GameBoard board = new GameBoard(5, 5, List.of(Tile.antenna(2, 3)), List.of());

        // Hand-built boards have no start board to ask, so the antenna faces east.
        assertEquals(new PriorityAntenna(new Position(2, 3), Direction.EAST), board.getAntenna().orElseThrow());
    }

    @Test
    void aBoardWithoutAnAntennaHasNone() {
        assertTrue(new GameBoard(5, 5, List.of(), List.of()).getAntenna().isEmpty());
    }

    @Test
    void aBoardCannotHaveTwoAntennas() {
        assertThrows(IllegalArgumentException.class,
                () -> new GameBoard(5, 5, List.of(Tile.antenna(0, 0), Tile.antenna(1, 1)), List.of()));
    }

    @Test
    void nothingCanEnterTheAntennaFromAnySide() {
        Position antenna = new Position(2, 2);
        GameBoard board = new GameBoard(5, 5, List.of(Tile.antenna(2, 2)), List.of());

        for (Direction direction : Direction.values()) {
            Position neighbour = antenna.moveIn(direction.opposite(), 1);
            assertFalse(board.canMove(neighbour, direction), "entered from " + neighbour);
        }
    }

    @Test
    void theAntennaOnlyBlocksItsOwnTile() {
        GameBoard board = new GameBoard(5, 5, List.of(Tile.antenna(2, 2)), List.of());

        // Driving past it, alongside it, is fine.
        assertTrue(board.canMove(new Position(1, 1), Direction.EAST));
        assertTrue(board.canMove(new Position(1, 2), Direction.NORTH));
    }

    @Test
    void trainingPointsTheAntennaTowardsTheCourse() {
        MapLayout layout = new MapLayout("course", "Course", List.of(
                start(0, 0, 0, Tile.spawnPoint(1, 4), Tile.antenna(0, 4)),
                game(3, 0, 0, Tile.checkpoint(2, 3, 1))));

        GameBoard board = GameBoard.training(layout);

        assertEquals(new PriorityAntenna(new Position(0, 4), Direction.EAST), board.getAntenna().orElseThrow());
    }

    @Test
    void trainingRefusesAMapWithoutAnAntenna() {
        MapLayout layout = new MapLayout("course", "Course", List.of(
                start(0, 0, 0, Tile.spawnPoint(1, 4)),
                game(3, 0, 0, Tile.checkpoint(2, 3, 1))));

        var error = assertThrows(IllegalArgumentException.class, () -> GameBoard.training(layout));
        assertTrue(error.getMessage().contains("priority antenna"), error.getMessage());
    }
}
