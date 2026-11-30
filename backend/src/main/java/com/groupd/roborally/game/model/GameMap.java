package com.groupd.roborally.game.model;

import com.groupd.roborally.maps.validation.MapLayoutValidator;

import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.model.PlacedBoard;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** The grid a game is played on. */
public class GameMap {

    private final MapLayout layout;

    public MapLayout getLayout() { return layout; }

    private final int width;
    private final int height;
    private final Map<Position, Tile> specialTiles;
    private final List<Position> spawnPositions;
    private final PriorityAntenna antenna;
    /** Reboot tokens of the map by the board ID they lie on, in a stable order. */
    private final Map<String, List<Position>> rebootPositionsByBoard;
    /** Special rule: a reboot token on the start board is the one every robot reboots onto. */
    private final List<Position> mapRebootPositions;
    private final List<BoardArea> boardAreas;

    /** Where one placed board lies on the map. */
    private record BoardArea(String boardId, BoardKind kind, int x, int y, int width, int height) {
        boolean contains(Position position) {
            return position.x() >= x && position.x() < x + width && position.y() >= y && position.y() < y + height;
        }
    }

    //constructor for testing
    public GameMap(int width, int height, List<Tile> seedTiles, List<Position> spawnPositions) {
        this(width, height, seedTiles, spawnPositions, null, Direction.EAST);
    }

    //constructor for testing
    public GameMap(int width, int height, List<Tile> seedTiles) {
        this(width, height, seedTiles, seedTiles.stream()
                .filter(Tile::isSpawnPoint)
                .map(tile -> new Position(tile.x(), tile.y()))
                .toList());
    }

    //used in production
    private GameMap(int width, int height, List<Tile> seedTiles, List<Position> spawnPositions, MapLayout layout, Direction antennaFacing) {
        this.layout = layout;
        this.boardAreas = layout == null ? List.of() : layout.boards().stream()
                .map(board -> new BoardArea(board.boardId(), board.kind(), board.x(), board.y(),
                        rotatedWidth(board), rotatedHeight(board)))
                .toList();
        Map<String, List<Position>> rebootByBoard = new HashMap<>();
        if (layout != null) {
            for (Tile tile : seedTiles) {
                if (tile.rebootToken() == null) continue;
                for (var area : boardAreas) {
                    var position = new Position(tile.x(), tile.y());
                    if (area.contains(position)) {
                        rebootByBoard.computeIfAbsent(area.boardId(), boardId -> new ArrayList<>()).add(position);
                        break;
                    }
                }
            }
        }
        this.rebootPositionsByBoard = Map.copyOf(rebootByBoard);
        this.mapRebootPositions = boardAreas.stream()
                .filter(area -> area.kind() == BoardKind.START)
                .flatMap(area -> rebootByBoard.getOrDefault(area.boardId(), List.of()).stream())
                .toList();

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
        this.antenna = findAntenna(seedTiles, antennaFacing);
    }

    private static PriorityAntenna findAntenna(List<Tile> tiles, Direction facing) {
        List<Tile> antennas = tiles.stream().filter(Tile::hasAntenna).toList();
        if (antennas.size() > 1) {
            throw new IllegalArgumentException("A board can only have one priority antenna.");
        }
        return antennas.isEmpty()
                ? null
                : new PriorityAntenna(new Position(antennas.getFirst().x(), antennas.getFirst().y()), facing);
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

    public Optional<PriorityAntenna> getAntenna() {
        return Optional.ofNullable(antenna);
    }

    /**
     * Whether a robot (or anything else) can step one tile from {@code from}
     * in {@code direction} onto a tile of the map: false for walls, the antenna and
     * the map edge. Movement rules use {@link #isBlocked} and {@link #isFallPosition}
     * instead, because stepping off the map or onto a pit is a fall, not a blocked move.
     */
    public boolean canMove(Position from, Direction direction) {
        Position to = from.moveIn(direction, 1);

        // Prevent movement outside the board
        if (!isOnMap(to)) {
            return false;
        }

        // Nothing can enter the antenna's space; it acts as a wall on all sides.
        if (antenna != null && antenna.position().equals(to)) {
            return false;
        }

        // A wall can be stored either on the current tile or on the neighbouring tile.
        return !hasWall(from, direction)
                && !hasWall(to, direction.getOppositeDirection());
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

    /** True when a wall (on either side of the line between the tiles) or the antenna stops a step. Off the map is open. */
    public boolean isBlocked(Position from, Direction direction) {
        Position to = from.moveIn(direction, 1);
        if (antenna != null && antenna.position().equals(to)) {
            return true;
        }
        return hasWall(from, direction) || (isOnMap(to) && hasWall(to, direction.getOppositeDirection()));
    }

    public boolean isOnMap(Position position) {
        if (layout == null) {
            return position.x() >= 0 && position.x() < width && position.y() >= 0 && position.y() < height;
        }
        return boardAreas.stream().anyMatch(area -> area.contains(position));
    }

    public boolean hasPitAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile != null && tile.hasPit();
    }

    /** A robot entering this position (off the map or onto a pit) falls and reboots. */
    public boolean isFallPosition(Position position) {
        return !isOnMap(position) || hasPitAt(position);
    }

    /** The laser on this tile, or null. */
    public Laser findLaserAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile == null ? null : tile.laser();
    }

    /** Every tile with a board laser, in a stable order (top to bottom, left to right). */
    public List<Position> getLaserPositions() {
        return specialTiles.values().stream()
                .filter(tile -> tile.laser() != null)
                .map(tile -> new Position(tile.x(), tile.y()))
                .sorted(java.util.Comparator.comparingInt(Position::y).thenComparingInt(Position::x))
                .toList();
    }

    /**
     * The reboot token a robot that fell from {@code from} goes to. If the course has a reboot token on its start
     * board, every robot reboots onto it (the map's special rule), wherever it fell from. Otherwise it is
     * the token of the board {@code from} lies on (the nearest one if the board has several). Empty when there
     * is no such token: the robot then reboots on its start space.
     */
    public Optional<Position> findRebootPositionFor(Position from) {
        if (!mapRebootPositions.isEmpty()) {
            return nearest(mapRebootPositions, from);
        }
        for (BoardArea area : boardAreas) {
            if (area.contains(from)) {
                return nearest(rebootPositionsByBoard.getOrDefault(area.boardId(), List.of()), from);
            }
        }
        return Optional.empty();
    }

    private static Optional<Position> nearest(List<Position> tokens, Position from) {
        return tokens.stream().min(java.util.Comparator
                .comparingInt((Position token) -> Math.abs(token.x() - from.x()) + Math.abs(token.y() - from.y()))
                .thenComparingInt(Position::y).thenComparingInt(Position::x));
    }

    /** The arrow of the reboot token at this position, or null if there is none. */
    public Direction findRebootDirectionAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile == null || tile.rebootToken() == null ? null : tile.rebootToken().direction();
    }

    /** The belt on this tile, or null. */
    public Conveyor findConveyorAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile == null ? null : tile.conveyor();
    }

    /** The push panel on this tile, or null. */
    public PushPanel findPushPanelAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile == null ? null : tile.pushPanel();
    }

    public GearRotation findGearAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile == null ? null : tile.gear();
    }

    public Integer findCheckpointAt(Position position) {
        Tile tile = specialTiles.get(position);
        return tile == null ? null : tile.checkpointNumber();
    }

    public int getFinalCheckpointNumber() {
        return specialTiles.values().stream()
                .map(Tile::checkpointNumber)
                .filter(number -> number != null)
                .mapToInt(Integer::intValue)
                .max()
                .orElse(0);
    }

    /** Compiles a validated arrangement of placed boards into gameplay coordinates. */
    public static GameMap createFromLayout(MapLayout layout) {
        MapLayoutValidator.requireValid(layout);

        PlacedBoard startBoard = layout.boards().stream()
                    .filter(board -> board.kind() == BoardKind.START)
                    .findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("A layout needs a start board."));

        List<Tile> tiles = new ArrayList<>();
        List<Position> spawns = new ArrayList<>();
        int width = 0;
        int height = 0;

        for (var block : layout.boards()) {
            if (block.x() < 0 || block.y() < 0) {
                throw new IllegalArgumentException("Training currently requires positive board coordinates.");
            }

            width = Math.max(width, block.x() + rotatedWidth(block));
            height = Math.max(height, block.y() + rotatedHeight(block));

            for (Tile tile : block.tiles()) {
                Tile rotated = rotateTile(tile, block.kind().getWidth(), block.rotation());
                int x = block.x() + rotated.x();
                int y = block.y() + rotated.y();
                Tile placed = rotated.copyAt(x, y);
                tiles.add(placed);

                if (placed.isSpawnPoint()) {
                    spawns.add(new Position(x, y));
                }
            }
        }

        if (spawns.isEmpty()) {
            throw new IllegalArgumentException("Training requires a spawn point.");
        }

        if (tiles.stream().noneMatch(Tile::hasAntenna)) {
            throw new IllegalArgumentException("A playable map needs a priority antenna.");
        }

        return new GameMap(width, height, tiles, spawns, layout, startBoard.getMapDirection());
    }

    private static int rotatedWidth(PlacedBoard board) {
        return board.rotation() == 90 || board.rotation() == 270 ? 10 : board.kind().getWidth();
    }

    private static int rotatedHeight(PlacedBoard board) {
        return board.rotation() == 90 || board.rotation() == 270 ? board.kind().getWidth() : 10;
    }

    private static Direction rotate(Direction direction, int rotation) {
        if (direction == null) return null;
        Direction rotated = direction;
        for (int turn = 0; turn < rotation / 90; turn++) rotated = rotated.rotateRight();
        return rotated;
    }

    private static Walls rotate(Walls walls, int rotation) {
        if (walls == null) return null;
        boolean[] original = {walls.north(), walls.east(), walls.south(), walls.west()};
        boolean[] rotated = new boolean[4];
        for (int side = 0; side < 4; side++) rotated[(side + rotation / 90) % 4] = original[side];
        return new Walls(rotated[0], rotated[1], rotated[2], rotated[3]);
    }

    private static Tile rotateTile(Tile tile, int boardWidth, int rotation) {
        int x = tile.x();
        int y = tile.y();
        if (rotation == 90) {
            x = 9 - tile.y();
            y = tile.x();
        } else if (rotation == 180) {
            x = boardWidth - 1 - tile.x();
            y = 9 - tile.y();
        } else if (rotation == 270) {
            x = tile.y();
            y = boardWidth - 1 - tile.x();
        }

        return new Tile(x, y, tile.hasPit(), rotate(tile.walls(), rotation), tile.hasAntenna(), tile.isSpawnPoint(),
                tile.gear(), tile.conveyor() == null ? null : new Conveyor(rotate(tile.conveyor().direction(), rotation),
                        tile.conveyor().isExpress()),
                tile.checkpointNumber(), tile.pushPanel() == null ? null : new PushPanel(
                        rotate(tile.pushPanel().direction(), rotation), tile.pushPanel().activeRegisters()),
                tile.occupyingPlayerId(), tile.laser() == null ? null : new Laser(
                        rotate(tile.laser().direction(), rotation), tile.laser().beams()),
                tile.rebootToken() == null ? null : new RebootToken(
                        rotate(tile.rebootToken().direction(), rotation)));
    }
}
