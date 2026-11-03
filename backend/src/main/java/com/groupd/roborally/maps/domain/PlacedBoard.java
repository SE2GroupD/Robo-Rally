package com.groupd.roborally.maps.domain;

import com.groupd.roborally.game.domain.Direction;
import com.groupd.roborally.game.domain.Tile;

import java.util.List;

/** Position is the rotated top-left; tile coordinates remain local and unrotated. */
public record PlacedBoard(String id, BoardKind kind, int x, int y, int rotation, List<Tile> tiles) {

    public PlacedBoard {
        tiles = List.copyOf(tiles);
    }

    // For a start board: the side the racing course lies on. Depends only on rotation. Used for giving antenna a facing direction.
    public Direction getCourseDirection() {
        return switch (rotation) {
            case 0 -> Direction.EAST;
            case 90 -> Direction.SOUTH;
            case 180 -> Direction.WEST;
            case 270 -> Direction.NORTH;
            default -> throw new IllegalStateException("Invalid rotation: " + rotation);
        };
    }
}
