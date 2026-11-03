package com.groupd.roborally.maps.domain.definition;

import com.groupd.roborally.game.domain.Tile;
import com.groupd.roborally.maps.domain.BoardKind;
import java.util.List;

public record BoardTemplate(String id, String name, BoardKind kind, int width, int height, List<Tile> tiles) {

    public BoardTemplate {
        tiles = List.copyOf(tiles);
    }
}
