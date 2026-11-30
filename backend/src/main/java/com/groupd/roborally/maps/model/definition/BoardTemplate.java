package com.groupd.roborally.maps.model.definition;

import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.BoardKind;
import java.util.List;

public record BoardTemplate(String templateId, String name, BoardKind kind, int width, int height, List<Tile> tiles) {

    public BoardTemplate {
        tiles = List.copyOf(tiles);
    }
}
