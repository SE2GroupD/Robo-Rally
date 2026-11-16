package com.groupd.roborally.maps.mapper;

import com.groupd.roborally.maps.model.PlacedBoard;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.game.model.RebootToken;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.definition.BoardTemplate;
import com.groupd.roborally.maps.model.definition.CourseDefinition;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.UnaryOperator;

/** Composes validated definitions without modifying shared terrain. */
public final class MapLayoutAssembler {

    public MapLayout assemble(CourseDefinition course, Map<String, BoardTemplate> templates) {
        var boards = course.boards().stream().map(placement -> {
            var template = templates.get(placement.templateId());
            var tiles = new ArrayList<>(template.tiles());

            for (var checkpoint : course.checkpoints()) {
                if (checkpoint.boardId().equals(placement.id())) {
                    updateTile(tiles, checkpoint.x(), checkpoint.y(), tile -> tile.copyWithCheckpoint(checkpoint.number()));
                }
            }
            for (var token : course.rebootTokens()) {
                if (token.boardId().equals(placement.id())) {
                    updateTile(tiles, token.x(), token.y(), tile -> tile.copyWithRebootToken(new RebootToken(token.direction())));
                }
            }

            return new PlacedBoard(placement.id(), template.kind(), placement.x(), placement.y(),
                    placement.rotation(), tiles);
        }).toList();

        return new MapLayout(course.id(), course.name(), boards);
    }

    /** Changes the tile at (x, y), adding a blank one first if the template has nothing there. */
    private void updateTile(List<Tile> tiles, int x, int y, UnaryOperator<Tile> change) {
        var original = tiles.stream().filter(tile -> tile.x() == x && tile.y() == y)
                .findFirst().orElse(Tile.createBlank(x, y));
        var changed = change.apply(original);
        int index = tiles.indexOf(original);

        if (index < 0) {
            tiles.add(changed);
        } else {
            tiles.set(index, changed);
        }
    }
}
