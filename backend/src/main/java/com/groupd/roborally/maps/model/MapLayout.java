package com.groupd.roborally.maps.model;

import java.util.List;

public record MapLayout(String mapId, String name, List<PlacedBoard> boards) {

    public MapLayout(List<PlacedBoard> boards) {
        this(null, null, boards);
    }

    public MapLayout {
        boards = List.copyOf(boards);
    }
}
