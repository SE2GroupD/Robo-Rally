package com.groupd.roborally.maps.model.definition;

import java.util.List;

public record CatalogDefinition(String defaultMapId, List<String> startTemplates, List<String> boardTemplates, List<String> maps) {

    public CatalogDefinition {
        startTemplates = List.copyOf(startTemplates);
        boardTemplates = List.copyOf(boardTemplates);
        maps = List.copyOf(maps);
    }
}
