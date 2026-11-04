package com.groupd.roborally.maps.mapper;

import com.groupd.roborally.maps.model.PlacedBoard;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.definition.BoardTemplate;
import com.groupd.roborally.maps.model.definition.CourseDefinition;

import java.util.ArrayList;
import java.util.Map;

/** Composes validated definitions without modifying shared terrain. */
public final class MapLayoutAssembler {

    public MapLayout assemble(CourseDefinition course, Map<String, BoardTemplate> templates) {
        var boards = course.boards().stream().map(placement -> {
            var template = templates.get(placement.templateId());
            var tiles = new ArrayList<>(template.tiles());

            for (var checkpoint : course.checkpoints()) {
                if (!checkpoint.boardId().equals(placement.id())) {
                    continue;
                }

                var original = tiles.stream()
                        .filter(tile -> tile.x() == checkpoint.x() && tile.y() == checkpoint.y())
                        .findFirst().orElse(Tile.createBlank(checkpoint.x(), checkpoint.y()));
                var combined = addCheckpointToTile(original, checkpoint.number());
                int index = tiles.indexOf(original);

                if (index < 0) {
                    tiles.add(combined);
                } else {
                    tiles.set(index, combined);
                }
            }

            return new PlacedBoard(placement.id(), template.kind(), placement.x(), placement.y(),
                    placement.rotation(), tiles);
        }).toList();

        return new MapLayout(course.id(), course.name(), boards);
    }

    private Tile addCheckpointToTile(Tile tile, int number) {
        return new Tile(tile.x(), tile.y(), tile.hasPit(), tile.walls(), tile.hasAntenna(),
                tile.isSpawnPoint(), tile.gear(), tile.conveyor(), number, tile.pushPanel());
    }
}
