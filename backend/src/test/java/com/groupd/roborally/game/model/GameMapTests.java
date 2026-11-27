package com.groupd.roborally.game.model;

import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.model.PlacedBoard;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GameMapTests {

    private static PlacedBoard start(int x, int y, int rotation, Tile... tiles) {
        return new PlacedBoard("start", BoardKind.START, x, y, rotation, List.of(tiles));
    }

    private static PlacedBoard game(int x, int y, int rotation, Tile... tiles) {
        return new PlacedBoard("game", BoardKind.GAME, x, y, rotation, List.of(tiles));
    }

    @Test
    void rejectsNonPositiveDimensions() {
        assertThrows(IllegalArgumentException.class, () -> new GameMap(0, 5, List.of(), List.of()));
        assertThrows(IllegalArgumentException.class, () -> new GameMap(5, -1, List.of(), List.of()));
    }

    @Test
    void verifySpawnPositionsCanBeDerivedFromSpawnTiles() {
        GameMap board = new GameMap(4, 4, List.of(Tile.createSpawnPoint(0, 1), Tile.createPit(2, 2), Tile.createSpawnPoint(0, 3)));

        assertEquals(List.of(new Position(0, 1), new Position(0, 3)), board.getSpawnPositions());
        assertEquals(4, board.getWidth());
        assertEquals(4, board.getHeight());
        assertNull(board.getLayout());
    }

    @Test
    void verifyEdgesBlockMovementInEveryDirection() {
        GameMap board = new GameMap(3, 3, List.of(), List.of());

        assertFalse(board.canMove(new Position(0, 1), Direction.WEST));
        assertFalse(board.canMove(new Position(2, 1), Direction.EAST));
        assertFalse(board.canMove(new Position(1, 0), Direction.NORTH));
        assertFalse(board.canMove(new Position(1, 2), Direction.SOUTH));
        assertTrue(board.canMove(new Position(1, 1), Direction.NORTH));
    }

    @Test
    void verifyWallsBlockFromEitherSideOfTheEdge() {
        GameMap board = new GameMap(3, 3, List.of(
                Tile.createWithWalls(1, 1, new Walls(true, false, false, false)),
                Tile.createWithWalls(2, 2, new Walls(false, false, false, true))), List.of());

        assertFalse(board.canMove(new Position(1, 1), Direction.NORTH));
        assertFalse(board.canMove(new Position(1, 0), Direction.SOUTH));
        assertFalse(board.canMove(new Position(1, 2), Direction.EAST));
        assertFalse(board.canMove(new Position(2, 2), Direction.WEST));
        assertTrue(board.canMove(new Position(1, 1), Direction.EAST));
    }

    @Test
    void verifyLookupsReturnTheFeatureOrNull() {
        Conveyor belt = new Conveyor(Direction.EAST);
        PushPanel panel = new PushPanel(Direction.SOUTH, List.of(2));
        GameMap board = new GameMap(4, 1, List.of(
                Tile.createConveyorTile(0, 0, belt),
                Tile.createPushPanelTile(1, 0, panel),
                Tile.createGearTile(2, 0, GearRotation.COUNTERCLOCKWISE),
                Tile.createCheckpoint(3, 0, 4)), List.of());

        assertEquals(belt, board.findConveyorAt(new Position(0, 0)));
        assertEquals(panel, board.findPushPanelAt(new Position(1, 0)));
        assertEquals(GearRotation.COUNTERCLOCKWISE, board.findGearAt(new Position(2, 0)));
        assertEquals(4, board.findCheckpointAt(new Position(3, 0)));
        assertEquals(4, board.getFinalCheckpointNumber());

        Position empty = new Position(9, 9);
        assertNull(board.findConveyorAt(empty));
        assertNull(board.findPushPanelAt(empty));
        assertNull(board.findGearAt(empty));
        assertNull(board.findCheckpointAt(empty));
    }

    @Test
    void verifyBoardWithoutCheckpointsHasNoFinalCheckpoint() {
        assertEquals(0, new GameMap(2, 2, List.of(Tile.createPit(0, 0)), List.of()).getFinalCheckpointNumber());
    }

    @Test
    void verifyTrainingCompilesARectangularLayout() {
        MapLayout layout = new MapLayout("course", "Course", List.of(
                start(0, 0, 0, Tile.createSpawnPoint(1, 4), Tile.createAntenna(0, 4)),
                game(3, 0, 0, Tile.createCheckpoint(2, 3, 1), Tile.createPit(5, 5))));

        GameMap board = GameMap.createFromLayout(layout);

        assertSame(layout, board.getLayout());
        assertEquals(13, board.getWidth());
        assertEquals(10, board.getHeight());
        assertEquals(List.of(new Position(1, 4)), board.getSpawnPositions());
        assertEquals(1, board.findCheckpointAt(new Position(5, 3)));
        assertEquals(4, board.getSpecialTiles().size());
    }

    @Test
    void verifyTrainingRejectsNegativeAndSpawnlessLayouts() {
        for (MapLayout invalid : List.of(
                new MapLayout(List.of(start(-3, 0, 0, Tile.createSpawnPoint(0, 0)), game(0, 0, 0))),
                new MapLayout(List.of(start(0, -10, 0, Tile.createSpawnPoint(0, 0)), game(3, -10, 0))),
                new MapLayout(List.of(start(0, 0, 0), game(3, 0, 0))))) {
            assertThrows(IllegalArgumentException.class, () -> GameMap.createFromLayout(invalid));
        }
    }

    @Test
    void verifyTrainingCompilesRotatedNonRectangularLayouts() {
        MapLayout layout = new MapLayout("course", "Course", List.of(
                game(0, 0, 0, Tile.createCheckpoint(1, 1, 1)),
                new PlacedBoard("game-2", BoardKind.GAME, 10, 0, 0, List.of()),
                start(5, 10, 270, Tile.createSpawnPoint(1, 4), Tile.createAntenna(0, 4),
                        Tile.createConveyorTile(2, 4, new Conveyor(Direction.EAST)))));

        GameMap board = GameMap.createFromLayout(layout);

        assertEquals(20, board.getWidth());
        assertEquals(13, board.getHeight());
        assertEquals(List.of(new Position(9, 11)), board.getSpawnPositions());
        assertEquals(Direction.NORTH, board.findConveyorAt(new Position(9, 10)).direction());
        assertTrue(board.isOnMap(new Position(0, 9)));
        assertTrue(board.isOnMap(new Position(9, 12)));
        assertFalse(board.isOnMap(new Position(0, 11)));
        assertTrue(board.isFallPosition(new Position(0, 11)));
    }

    @Test
    void verifyTrainingRejectsLayoutsTheValidatorRejects() {
        assertThrows(IllegalArgumentException.class,
                () -> GameMap.createFromLayout(new MapLayout(List.of(game(0, 0, 0)))));
    }

    // ---- priority antenna ----

    @Test
    void verifyTheAntennaIsFoundOnItsTile() {
        GameMap board = new GameMap(5, 5, List.of(Tile.createAntenna(2, 3)), List.of());

        // Hand-built boards have no start board to ask, so the antenna faces east.
        assertEquals(new PriorityAntenna(new Position(2, 3), Direction.EAST), board.getAntenna().orElseThrow());
    }

    @Test
    void verifyABoardWithoutAnAntennaHasNone() {
        assertTrue(new GameMap(5, 5, List.of(), List.of()).getAntenna().isEmpty());
    }

    @Test
    void verifyABoardCannotHaveTwoAntennas() {
        assertThrows(IllegalArgumentException.class,
                () -> new GameMap(5, 5, List.of(Tile.createAntenna(0, 0), Tile.createAntenna(1, 1)), List.of()));
    }

    @Test
    void verifyNothingCanEnterTheAntennaFromAnySide() {
        Position antenna = new Position(2, 2);
        GameMap board = new GameMap(5, 5, List.of(Tile.createAntenna(2, 2)), List.of());

        for (Direction direction : Direction.values()) {
            Position neighbour = antenna.moveIn(direction.getOppositeDirection(), 1);
            assertFalse(board.canMove(neighbour, direction), "entered from " + neighbour);
        }
    }

    @Test
    void verifyTheAntennaOnlyBlocksItsOwnTile() {
        GameMap board = new GameMap(5, 5, List.of(Tile.createAntenna(2, 2)), List.of());

        // Driving past it, alongside it, is fine.
        assertTrue(board.canMove(new Position(1, 1), Direction.EAST));
        assertTrue(board.canMove(new Position(1, 2), Direction.NORTH));
    }

    @Test
    void verifyTrainingPointsTheAntennaTowardsTheCourse() {
        MapLayout layout = new MapLayout("course", "Course", List.of(
                start(0, 0, 0, Tile.createSpawnPoint(1, 4), Tile.createAntenna(0, 4)),
                game(3, 0, 0, Tile.createCheckpoint(2, 3, 1))));

        GameMap board = GameMap.createFromLayout(layout);

        assertEquals(new PriorityAntenna(new Position(0, 4), Direction.EAST), board.getAntenna().orElseThrow());
    }

    @Test
    void verifyTrainingRefusesAMapWithoutAnAntenna() {
        MapLayout layout = new MapLayout("course", "Course", List.of(
                start(0, 0, 0, Tile.createSpawnPoint(1, 4)),
                game(3, 0, 0, Tile.createCheckpoint(2, 3, 1))));

        var error = assertThrows(IllegalArgumentException.class, () -> GameMap.createFromLayout(layout));
        assertTrue(error.getMessage().contains("priority antenna"), error.getMessage());
    }
}
