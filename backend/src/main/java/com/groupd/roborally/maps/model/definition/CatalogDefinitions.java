package com.groupd.roborally.maps.model.definition;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Parsed catalog definitions, independent of the resource loading mechanism. */
public record CatalogDefinitions(
        String source,
        CatalogDefinition catalog,
        Map<String, BoardTemplate> templates,
        Map<String, MapDefinition> maps) {

    public CatalogDefinitions {
        templates = Collections.unmodifiableMap(new LinkedHashMap<>(templates));
        maps = Collections.unmodifiableMap(new LinkedHashMap<>(maps));
    }
}
