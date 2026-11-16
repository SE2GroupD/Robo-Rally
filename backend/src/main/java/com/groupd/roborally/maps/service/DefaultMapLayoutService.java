package com.groupd.roborally.maps.service;

import com.groupd.roborally.maps.model.definition.CatalogDefinitions;

import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.maps.validation.MapDefinitionValidator;
import com.groupd.roborally.maps.mapper.MapLayoutAssembler;
import com.groupd.roborally.maps.repository.ClasspathMapCatalogRepository;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.model.definition.BoardTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class DefaultMapLayoutService implements MapLayoutService {

    private final List<MapLayout> layouts;
    private final Map<String, MapLayout> layoutsById;
    private final String defaultMapId;

    public DefaultMapLayoutService() {
        this(new ClasspathMapCatalogRepository().load("map-catalog.json"));
    }

    public DefaultMapLayoutService(CatalogDefinitions definitions) {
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

    @Override
    public List<MapLayout> getLayouts() {
        return layouts;
    }

    @Override
    public MapLayout getDefaultLayout() {
        return layoutsById.get(defaultMapId);
    }

    @Override
    public MapLayout getLayout(String id) {
        var layout = id == null ? null : layoutsById.get(id);

        if (layout == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Map not found.");
        }

        return layout;
    }
}
