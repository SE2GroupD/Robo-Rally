package com.example.demo.game;

import com.example.demo.model.Conveyor;
import com.example.demo.model.Direction;
import com.example.demo.model.GearRotation;
import com.example.demo.model.Position;
import com.example.demo.model.PushPanel;
import com.example.demo.model.Tile;
import com.example.demo.model.Walls;
import com.example.demo.model.layout.MapLayout;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The grid a game is played on. */
public class GameBoard {

    private final MapLayout layout;

    public MapLayout getLayout() { return layout; }

    private final int width;
    private final int height;
    private final Map<Position, Tile> specialTiles;
    private final List<Position> spawnPositions;

    public GameBoard(int width, int height, List<Tile> seedTiles, List<Position> spawnPositions) {
        this(width, height, seedTiles, spawnPositions, null);
    }

    private GameBoard(int width, int height, List<Tile> seedTiles, List<Position> spawnPositions, MapLayout layout) {
        this.layout = layout;

        if (width <= 0 || height <= 0) {
            throw new IllegalArgumentException("Board dimensions must be positive.");
        }
        this.width = width;
        this.height = height;
        this.specialTiles = new HashMap<>();
        for (Tile tile : seedTiles) {
            this.specialTiles.put(new Position(tile.x(), tile.y()), tile);
        }
        this.spawnPositions = List.copyOf(spawnPositions);
    }

    public GameBoard(int width, int height, List<Tile> seedTiles) {
        this(width, height, seedTiles, seedTiles.stream()
                .filter(Tile::isSpawnPoint)
                .map(t -> new Position(t.x(), t.y()))
                .toList());
    }

    public int getWidth() { return width; }
    public int getHeight() { return height; }

    /** For sending the special tiles over the API. */
    public List<Tile> getSpecialTiles() {
        return List.copyOf(specialTiles.values());
    }

    /** Where new robots are placed, in assignment order. */
    public List<Position> getSpawnPositions() {
        return spawnPositions;
    }

    /**
     * Whether a robot (or anything else) can step one tile from {@code from}
     * in {@code direction}. The board edge counts as a wall for now.
     */
    public boolean canMove(Position from, Direction direction) {
        Position to = from.moveIn(direction, 1);

        // Prevent movement outside the board
        if (to.x() < 0 || to.x() >= width || to.y() < 0 || to.y() >= height) {
            return false;
        }

        // A wall can be stored either on the current tile or on the neighbouring tile.
        return !hasWall(from, direction)
                && !hasWall(to, direction.opposite());
    }

    private boolean hasWall(Position position, Direction direction) {
        Tile tile = specialTiles.get(position);

        // Normal tiles have no walls
        if (tile == null || tile.walls() == null) {
            return false;
        }

        Walls walls = tile.walls();

        return switch (direction) {
            case NORTH -> walls.north();
            case EAST -> walls.east();
            case SOUTH -> walls.south();
            case WEST -> walls.west();
        };
    }

    /** The belt on this tile, or null. */
    public Conveyor conveyorAt(Position p) {
        Tile tile = specialTiles.get(p);
        return tile == null ? null : tile.conveyor();
    }

    /** The push panel on this tile, or null. */
    public PushPanel pushPanelAt(Position p) {
        Tile tile = specialTiles.get(p);
        return tile == null ? null : tile.pushPanel();
    }

    public GearRotation gearAt(Position p) {
        Tile tile = specialTiles.get(p);
        return tile == null ? null : tile.gear();
    }

    public Integer checkpointAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile == null ? null : tile.checkpointNumber();
    }

    public int finalCheckpointNumber() {
        return specialTiles.values().stream()
                .map(Tile::checkpointNumber)
                .filter(number -> number != null)
                .mapToInt(Integer::intValue)
                .max()
                .orElse(0);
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
}
