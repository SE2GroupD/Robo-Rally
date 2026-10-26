package com.example.demo.service;

import com.example.demo.maps.MapLayoutValidator;
import com.example.demo.model.BoardDefinition;
import com.example.demo.model.Conveyor;
import com.example.demo.model.Direction;
import com.example.demo.model.GameBoard;
import com.example.demo.model.GearRotation;
import com.example.demo.model.Position;
import com.example.demo.model.PushPanel;
import com.example.demo.model.Tile;
import com.example.demo.model.Walls;
import com.example.demo.model.layout.MapLayout;

import java.util.ArrayList;
import java.util.List;

/**
 * Builds GameBoards from board definitions or map layouts (these used to be static
 * methods on GameBoard, which kept the model dependent on the map validator).
 */
public final class BoardFactory {

    private BoardFactory() {
    }

    public static GameBoard assemble(List<BoardDefinition> boardDefinitions) {
        int totalWidth = 0;
        int maxHeight = 0;
        List<Tile> combinedTiles = new ArrayList<>();
        List<Position> combinedSpawns = new ArrayList<>();

        for (BoardDefinition def : boardDefinitions) {
            if (def == null) continue;
            int xOffset = totalWidth;
            if (def.specialTiles() != null) {
                for (Tile tile : def.specialTiles()) {
                    Tile translatedTile = new Tile(
                            tile.x() + xOffset,
                            tile.y(),
                            tile.hasPit(),
                            tile.walls(),
                            tile.hasAntenna(),
                            tile.isSpawnPoint(),
                            tile.gear(),
                            tile.conveyor(),
                            tile.checkpointNumber(),
                            tile.pushPanel(),
                            tile.occupyingPlayerId()
                    );
                    combinedTiles.add(translatedTile);
                    if (translatedTile.isSpawnPoint()) {
                        combinedSpawns.add(new Position(translatedTile.x(), translatedTile.y()));
                    }
                }
            }
            totalWidth += def.width();
            maxHeight = Math.max(maxHeight, def.height());
        }

        return new GameBoard(totalWidth, maxHeight, combinedTiles, combinedSpawns);
    }

    /** Compiles the unrotated rectangular training definition into gameplay coordinates. */
    public static GameBoard training(MapLayout layout) {
        MapLayoutValidator.requireValid(layout);
        List<Tile> tiles = new ArrayList<>();
        List<Position> spawns = new ArrayList<>();
        int width = 0;
        int height = 0;
        int area = 0;

        for (var block : layout.boards()) {
            if (block.rotation() != 0 || block.x() < 0 || block.y() < 0) {
                throw new IllegalArgumentException("Training currently requires an unrotated positive-coordinate layout.");
            }

            width = Math.max(width, block.x() + block.kind().width());
            height = Math.max(height, block.y() + 10);
            area += block.kind().width() * 10;

            for (Tile tile : block.tiles()) {
                int x = block.x() + tile.x();
                int y = block.y() + tile.y();
                tiles.add(new Tile(x, y, tile.hasPit(), tile.walls(), tile.hasAntenna(), tile.isSpawnPoint(),
                        tile.gear(), tile.conveyor(), tile.checkpointNumber(), tile.pushPanel()));

                if (tile.isSpawnPoint()) {
                    spawns.add(new Position(x, y));
                }
            }
        }

        if (area != width * height || spawns.isEmpty()) {
            throw new IllegalArgumentException("Training requires a filled rectangle and a spawn point.");
        }

        return new GameBoard(width, height, tiles, spawns, layout);
    }

    public static GameBoard classic() {
        List<Position> spawns = List.of(
                new Position(1, 1), new Position(1, 2), new Position(1, 3),
                new Position(1, 6), new Position(1, 7), new Position(1, 8));

        List<Tile> tiles = new ArrayList<>(List.of(
                Tile.pit(5, 5),
                Tile.pit(6, 5),
                Tile.gearTile(2, 2, GearRotation.CLOCKWISE),
                Tile.withWalls(8, 8, new Walls(true, false, false, true)),
                Tile.antenna(0, 0),
                Tile.checkpoint(10, 10, 1)));

        // Express belt north (existing).
        tiles.add(Tile.conveyorTile(4, 4, new Conveyor(Direction.NORTH, true)));
        tiles.add(Tile.conveyorTile(4, 3, new Conveyor(Direction.NORTH, true)));
        // Regular belt east with a corner turning south.
        tiles.add(Tile.conveyorTile(2, 7, new Conveyor(Direction.EAST)));
        tiles.add(Tile.conveyorTile(3, 7, new Conveyor(Direction.EAST)));
        tiles.add(Tile.conveyorTile(4, 7, new Conveyor(Direction.EAST)));
        tiles.add(Tile.conveyorTile(5, 7, new Conveyor(Direction.SOUTH)));
        tiles.add(Tile.conveyorTile(5, 8, new Conveyor(Direction.SOUTH)));
        // Express belt east.
        for (int x = 1; x <= 4; x++) {
            tiles.add(Tile.conveyorTile(x, 10, new Conveyor(Direction.EAST, true)));
        }
        // Push panels.
        tiles.add(Tile.pushPanelTile(7, 2, new PushPanel(Direction.SOUTH, List.of(1, 3, 5))));
        tiles.add(Tile.pushPanelTile(9, 3, new PushPanel(Direction.WEST, List.of(2, 4))));

        for (Position spawn : spawns) {
            tiles.add(Tile.spawnPoint(spawn.x(), spawn.y()));
        }
        return new GameBoard(12, 12, tiles, spawns);
    }
}
