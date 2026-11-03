package com.example.demo.maps.domain.definition;

import com.example.demo.game.domain.Tile;
import com.example.demo.maps.domain.BoardKind;
import java.util.List;

public record BoardTemplate(String id, String name, BoardKind kind, int width, int height, List<Tile> tiles) {

    public BoardTemplate {
        tiles = List.copyOf(tiles);
    }
}
