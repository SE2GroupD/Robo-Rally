package com.groupd.roborally.maps.validation;

import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.definition.CatalogDefinitions;

import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.definition.BoardPlacement;
import com.groupd.roborally.maps.model.definition.BoardTemplate;
import com.groupd.roborally.maps.model.definition.MapDefinition;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Checks resource definitions and references; geometry is validated after composition. */
public final class MapDefinitionValidator {

    public void validate(CatalogDefinitions loaded) {
        Map<String, BoardTemplate> templates = new HashMap<>();

        loaded.templates().forEach((source, template) -> {
            validateTemplate(source, template);

            require(templates.putIfAbsent(template.templateId(), template) == null, source, "Duplicate template ID: " + template.templateId());
            var expectedKind = loaded.catalog().startTemplates().contains(source) ? BoardKind.START : BoardKind.GAME;
            require(template.kind() == expectedKind, source, "Template " + template.templateId() + " has the wrong catalog kind.");
            validateAntenna(source, template);
        });

        Set<String> mapIds = new HashSet<>();
        loaded.maps().forEach((source, map) -> {
            validateMap(source, map, templates);
            require(mapIds.add(map.mapId()), source, "Duplicate map ID: " + map.mapId());
        });

        require(mapIds.contains(loaded.catalog().defaultMapId()), loaded.source(), "Default map must reference a registered map.");
    }

    private void validateTemplate(String source, BoardTemplate template) {
        require(isNonempty(template.templateId()) && isNonempty(template.name()), source, "Template needs an ID and name.");
        require(template.kind() != null, source, "Template " + template.templateId() + " needs a kind.");
        require(template.width() == template.kind().getWidth() && template.height() == 10, source,
                "Template " + template.templateId() + " has invalid dimensions.");

        Set<Position> positions = new HashSet<>();
        int spawnCount = 0;

        for (var tile : template.tiles()) {
            require(isInBounds(tile.x(), tile.y(), template), source, "Out-of-bounds tile in " + template.templateId());
            require(positions.add(new Position(tile.x(), tile.y())), source, "Duplicate tile in " + template.templateId());
            require(tile.checkpointNumber() == null, source, "Checkpoints belong to maps, not template " + template.templateId());
            require(tile.conveyor() == null || tile.conveyor().direction() != null, source, "Conveyor direction is required.");
            require(tile.pushPanel() == null || tile.pushPanel().direction() != null, source, "Push panel direction is required.");

            require(tile.laser() == null || (tile.laser().direction() != null && tile.laser().beams() >= 1),
                    source, "A laser needs a direction and at least one beam.");
            require(tile.laser() == null || (!tile.hasPit() && !tile.hasAntenna()), source,
                    "A laser cannot share a tile with a pit or the priority antenna.");
            require(tile.rebootToken() == null, source, "Reboot tokens belong to maps, not template " + template.templateId());

            if (tile.isSpawnPoint()) {
                spawnCount++;
                require(template.kind() == BoardKind.START && !tile.hasPit(), source, "Spawn tiles must be on a start board without a pit.");
            }
        }

        require(template.kind() != BoardKind.START || spawnCount > 0, source, "Start template needs spawn tiles.");
    }

    private void validateMap(String source, MapDefinition map, Map<String, BoardTemplate> templates) {
        require(isNonempty(map.mapId()) && isNonempty(map.name()), source, "Map needs an ID and name.");
        Map<String, BoardPlacement> boards = new HashMap<>();

        for (var board : map.boards()) {
            require(isNonempty(board.boardId()) && boards.putIfAbsent(board.boardId(), board) == null, source,
                    "Map " + map.mapId() + " needs unique nonempty board IDs.");
            require(templates.containsKey(board.templateId()), source, "Unknown template: " + board.templateId());
            require(board.x() != null && board.y() != null, source, "Board " + board.boardId() + " needs x and y.");
            require(board.rotation() != null && Set.of(0, 90, 180, 270).contains(board.rotation()), source,
                    "Invalid rotation for board " + board.boardId());
        }

        validateCheckpoints(source, map, boards, templates);
        validateRebootTokens(source, map, boards, templates);
    }

    private void validateRebootTokens(String source, MapDefinition map,
                                      Map<String, BoardPlacement> boards, Map<String, BoardTemplate> templates) {
        Set<String> positions = new HashSet<>();
        long startBoardTokens = map.rebootTokens().stream()
                .filter(token -> boards.get(token.boardId()) != null
                        && templates.get(boards.get(token.boardId()).templateId()).kind() == BoardKind.START)
                .count();
        require(startBoardTokens <= 1, source,
                "A map can have only one reboot token on its start board: it is the token every robot reboots onto.");

        for (var token : map.rebootTokens()) {
            var board = boards.get(token.boardId());
            require(board != null, source, "Reboot token references unknown board: " + token.boardId());
            var template = templates.get(board.templateId());

            require(token.x() != null && token.y() != null && isInBounds(token.x(), token.y(), template), source,
                    "Reboot token is outside its board.");
            require(token.direction() != null, source, "A reboot token needs an arrow direction.");
            require(positions.add(token.boardId() + ":" + token.x() + ":" + token.y()), source,
                    "Multiple reboot tokens occupy the same tile.");
            require(template.tiles().stream().noneMatch(tile -> tile.x() == token.x() && tile.y() == token.y()
                            && (tile.hasPit() || tile.hasAntenna())),
                    source, "A reboot token cannot share a tile with a pit or the priority antenna.");
            require(map.checkpoints().stream().noneMatch(checkpoint -> checkpoint.boardId().equals(token.boardId())
                            && checkpoint.x().equals(token.x()) && checkpoint.y().equals(token.y())),
                    source, "A reboot token cannot share a tile with a checkpoint.");
        }
    }

    private void validateCheckpoints(String source, MapDefinition map,
                                     Map<String, BoardPlacement> boards, Map<String, BoardTemplate> templates) {
        Set<Integer> numbers = new HashSet<>();
        Set<String> positions = new HashSet<>();

        for (var checkpoint : map.checkpoints()) {
            var board = boards.get(checkpoint.boardId());
            require(board != null, source, "Checkpoint references unknown board: " + checkpoint.boardId());
            var template = templates.get(board.templateId());

            require(template.kind() == BoardKind.GAME, source, "Checkpoints must be on game boards.");
            require(checkpoint.x() != null && checkpoint.y() != null
                    && isInBounds(checkpoint.x(), checkpoint.y(), template), source, "Checkpoint is outside its board.");
            require(checkpoint.number() != null && checkpoint.number() > 0 && numbers.add(checkpoint.number()),
                    source, "Checkpoint numbers must be positive and unique.");
            require(positions.add(checkpoint.boardId() + ":" + checkpoint.x() + ":" + checkpoint.y()), source,
                    "Multiple checkpoints occupy the same tile.");
            require(template.tiles().stream().noneMatch(tile -> tile.x() == checkpoint.x() && tile.y() == checkpoint.y() && tile.hasPit()),
                    source, "Checkpoint cannot occupy a pit.");
        }

        require(!numbers.isEmpty(), source, "Map needs at least one checkpoint.");
        for (int number = 1; number <= numbers.size(); number++) {
            require(numbers.contains(number), source, "Checkpoint numbers must be consecutive from 1.");
        }
    }

    private void validateAntenna(String source, BoardTemplate template) {
        var antennas = template.tiles().stream().filter(Tile::hasAntenna).toList();

        if (template.kind() == BoardKind.START) {
            require(antennas.size() == 1, source,
                    "Start template " + template.templateId() + " needs exactly one priority antenna.");
        } else {
            require(antennas.isEmpty(), source,
                    "The priority antenna belongs on the start board, not on " + template.templateId() + ".");
        }

        require(antennas.stream().noneMatch(tile -> tile.isSpawnPoint() || tile.hasPit()), source,
                "The priority antenna cannot share a tile with a spawn point or a pit.");
    }

    private boolean isInBounds(int x, int y, BoardTemplate template) {
        return x >= 0 && x < template.width() && y >= 0 && y < template.height();
    }

    private boolean isNonempty(String value) {
        return value != null && !value.isBlank();
    }

    private void require(boolean valid, String source, String message) {
        if (!valid) {
            throw new IllegalArgumentException(source + ": " + message);
        }
    }
}
