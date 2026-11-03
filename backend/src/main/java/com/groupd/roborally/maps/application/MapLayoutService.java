package com.groupd.roborally.maps.application;

import com.groupd.roborally.maps.domain.definition.CatalogDefinitions;

import com.groupd.roborally.game.domain.GameMap;
import com.groupd.roborally.maps.domain.MapDefinitionValidator;
import com.groupd.roborally.maps.domain.MapLayoutAssembler;
import com.groupd.roborally.maps.infrastructure.MapResourceLoader;
import com.groupd.roborally.maps.domain.MapLayout;
import com.groupd.roborally.maps.domain.definition.BoardTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class MapLayoutService {

    private final List<MapLayout> layouts;
    private final Map<String, MapLayout> layoutsById;
    private final String defaultMapId;

    public MapLayoutService() {
        this(new MapResourceLoader().load("map-catalog.json"));
    }

    public MapLayoutService(CatalogDefinitions definitions) {
        new MapDefinitionValidator().validate(definitions);

        var templates = new LinkedHashMap<String, BoardTemplate>();
        definitions.templates().values().forEach(template -> templates.put(template.id(), template));
        var assembled = new LinkedHashMap<String, MapLayout>();
        var assembler = new MapLayoutAssembler();

        definitions.courses().forEach((source, course) -> {
            try {
                var layout = assembler.assemble(course, templates);
                // Includes general layout validation and the current gameplay geometry limits.
                GameMap.createFromLayout(layout);
                assembled.put(layout.id(), layout);
            } catch (IllegalArgumentException exception) {
                throw new IllegalArgumentException(source + " (" + course.id() + "): " + exception.getMessage(), exception);
            }
        });

        layouts = List.copyOf(assembled.values());
        layoutsById = Map.copyOf(assembled);
        defaultMapId = definitions.catalog().defaultMapId();
    }

    public List<MapLayout> getLayouts() {
        return layouts;
    }

    public MapLayout getDefaultLayout() {
        return layoutsById.get(defaultMapId);
    }

    public MapLayout getLayout(String id) {
        var layout = id == null ? null : layoutsById.get(id);

        if (layout == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Map not found.");
        }

        return layout;
    }
}
