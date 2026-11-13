package com.groupd.roborally.support;

import com.groupd.roborally.game.model.Tile;

import java.util.List;

/** Helpers for comparing the tiles of courses that share a board. */
public final class MapTiles {

    private MapTiles() {
    }

    /**
     * The tiles as the board template defines them: without the reboot tokens a course puts on them, and
     * without the plain tiles the assembler adds only to hold such a token. Two courses can use the same
     * start board and still place their own token on it.
     */
    public static List<Tile> withoutCourseRebootTokens(List<Tile> tiles) {
        return tiles.stream()
                .map(tile -> tile.copyWithRebootToken(null))
                .filter(tile -> !tile.equals(Tile.createBlank(tile.x(), tile.y())))
                .toList();
    }
}
