package com.groupd.roborally.maps.validation;

import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.definition.CatalogDefinitions;

import com.groupd.roborally.game.model.Conveyor;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.PushPanel;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.definition.BoardPlacement;
import com.groupd.roborally.maps.model.definition.BoardTemplate;
import com.groupd.roborally.maps.model.definition.CatalogDefinition;
import com.groupd.roborally.maps.model.definition.CheckpointPlacement;
import com.groupd.roborally.maps.model.definition.MapDefinition;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Builds a minimal catalog in memory and breaks one rule at a time. */
class MapDefinitionValidatorTests {

    private static final String START = "start.json";
    private static final String GAME = "game.json";
    private static final String MAP = "map.json";

    private static final BoardTemplate START_TEMPLATE =
            new BoardTemplate("start", "Start", BoardKind.START, 3, 10, List.of(Tile.createSpawnPoint(1, 1), Tile.createAntenna(0, 4)));
    private static final BoardTemplate GAME_TEMPLATE =
            new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                    List.of(Tile.createPit(5, 5), Tile.createBlank(1, 1), Tile.createPit(1, 2)));
    private static final BoardPlacement START_PLACEMENT = new BoardPlacement("s", "start", 0, 0, 0);
    private static final BoardPlacement GAME_PLACEMENT = new BoardPlacement("g", "game", 3, 0, 0);
    private static final CheckpointPlacement CHECKPOINT = new CheckpointPlacement("g", 1, 1, 1);

    private static CatalogDefinitions catalog(String defaultMapId, BoardTemplate start, BoardTemplate game, MapDefinition map) {
        return new CatalogDefinitions("catalog.json",
                new CatalogDefinition(defaultMapId, List.of(START), List.of(GAME), List.of(MAP)),
                Map.of(START, start, GAME, game),
                Map.of(MAP, map));
    }

    private static MapDefinition map(List<BoardPlacement> boards, List<CheckpointPlacement> checkpoints) {
        return new MapDefinition("map", "Map", boards, checkpoints);
    }

    private static MapDefinition mapWith(CheckpointPlacement... checkpoints) {
        return map(List.of(START_PLACEMENT, GAME_PLACEMENT), List.of(checkpoints));
    }

    private static MapDefinition mapWith(BoardPlacement game) {
        return map(List.of(START_PLACEMENT, game), List.of(CHECKPOINT));
    }

    private static CatalogDefinitions withStart(BoardTemplate start) {
        return catalog("map", start, GAME_TEMPLATE, mapWith(CHECKPOINT));
    }

    private static CatalogDefinitions withGame(BoardTemplate game) {
        return catalog("map", START_TEMPLATE, game, mapWith(CHECKPOINT));
    }

    private static CatalogDefinitions withMap(MapDefinition map) {
        return catalog("map", START_TEMPLATE, GAME_TEMPLATE, map);
    }

    private static void assertInvalid(CatalogDefinitions loaded, String source, String message) {
        var error = assertThrows(IllegalArgumentException.class, () -> new MapDefinitionValidator().validate(loaded));
        assertTrue(error.getMessage().startsWith(source + ": "), error.getMessage());
        assertTrue(error.getMessage().contains(message), error.getMessage());
    }

    @Test
    void verifyMinimalCatalogIsValidAndBuildsALayout() {
        var loaded = withMap(mapWith(CHECKPOINT));

        assertDoesNotThrow(() -> new MapDefinitionValidator().validate(loaded));
        var service = new DefaultMapLayoutService(loaded);
        assertEquals("map", service.getDefaultLayout().mapId());
        assertEquals(List.of(service.getDefaultLayout()), service.getLayouts());
    }

    @Test
    void verifyTemplatesNeedIdNameKindAndCorrectDimensions() {
        assertInvalid(withGame(new BoardTemplate(null, "Game", BoardKind.GAME, 10, 10, List.of())), GAME, "needs an ID and name");
        assertInvalid(withGame(new BoardTemplate("game", " ", BoardKind.GAME, 10, 10, List.of())), GAME, "needs an ID and name");
        assertInvalid(withGame(new BoardTemplate("game", "Game", null, 10, 10, List.of())), GAME, "needs a kind");
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 9, List.of())), GAME, "invalid dimensions");
    }

    @Test
    void verifyTemplateKindMustMatchTheCatalogList() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.START, 3, 10, List.of(Tile.createSpawnPoint(0, 0)))),
                GAME, "wrong catalog kind");
    }

    @Test
    void verifySpawnsMustBeOnStartBoardsAwayFromPits() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10, List.of(Tile.createSpawnPoint(0, 0)))),
                GAME, "Spawn tiles must be on a start board");
        Tile spawnOnPit = new Tile(0, 0, true, null, false, true, null, null, null, null);
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10, List.of(spawnOnPit))),
                START, "without a pit");
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10, List.of(Tile.createPit(0, 0)))),
                START, "Start template needs spawn tiles");
    }

    @Test
    void verifyBeltsAndPushPanelsNeedADirection() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.createConveyorTile(0, 0, new Conveyor(null))))), GAME, "Conveyor direction is required");
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.createPushPanelTile(0, 0, new PushPanel(null, List.of(1)))))), GAME, "Push panel direction is required");
        assertDoesNotThrow(() -> new MapDefinitionValidator().validate(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.createPushPanelTile(0, 0, new PushPanel(Direction.EAST, List.of(1))))))));
    }

    @Test
    void verifyMapsNeedIdNameAndCompletePlacements() {
        assertInvalid(withMap(new MapDefinition(null, "Map", List.of(), List.of())), MAP, "Map needs an ID and name");
        assertInvalid(withMap(new MapDefinition("map", "", List.of(), List.of())), MAP, "Map needs an ID and name");
        assertInvalid(withMap(mapWith(new BoardPlacement("", "game", 3, 0, 0))), MAP, "unique nonempty board IDs");
        assertInvalid(withMap(mapWith(new BoardPlacement("g", "game", null, 0, 0))), MAP, "needs x and y");
        assertInvalid(withMap(mapWith(new BoardPlacement("g", "game", 3, null, 0))), MAP, "needs x and y");
        assertInvalid(withMap(mapWith(new BoardPlacement("g", "game", 3, 0, null))), MAP, "Invalid rotation");
        assertInvalid(withMap(mapWith(new BoardPlacement("g", "game", 3, 0, 45))), MAP, "Invalid rotation");
    }

    @Test
    void checkpointsMustBeOnGameBoardsInsideAndOffPits() {
        assertInvalid(withMap(mapWith(new CheckpointPlacement("s", 1, 1, 1))), MAP, "must be on game boards");
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", null, 1, 1))), MAP, "outside its board");
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", 1, null, 1))), MAP, "outside its board");
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", 1, -1, 1))), MAP, "outside its board");
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", 1, 10, 1))), MAP, "outside its board");
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", 5, 5, 1))), MAP, "cannot occupy a pit");
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", 1, 2, 1))), MAP, "cannot occupy a pit");
    }

    @Test
    void checkpointNumbersArePositiveUniqueAndConsecutive() {
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", 1, 1, null))), MAP, "positive and unique");
        assertInvalid(withMap(mapWith(new CheckpointPlacement("g", 1, 1, 0))), MAP, "positive and unique");
        assertInvalid(withMap(mapWith(CHECKPOINT, new CheckpointPlacement("g", 1, 1, 2))), MAP, "same tile");
        assertInvalid(withMap(mapWith(CHECKPOINT, new CheckpointPlacement("g", 2, 2, 3))), MAP, "consecutive from 1");
        assertInvalid(withMap(mapWith()), MAP, "at least one checkpoint");
    }

    @Test
    void verifyDefaultMapMustBeRegistered() {
        assertInvalid(catalog("missing", START_TEMPLATE, GAME_TEMPLATE, mapWith(CHECKPOINT)),
                "catalog.json", "Default map must reference a registered map");
    }

    @Test
    void verifyLayoutServiceNamesTheMapWhoseGeometryIsInvalid() {
        // Valid definitions, but the game board does not touch the start board.
        var detached = withMap(mapWith(new BoardPlacement("g", "game", 5, 0, 0)));

        var error = assertThrows(IllegalArgumentException.class, () -> new DefaultMapLayoutService(detached));

        assertTrue(error.getMessage().startsWith("map.json (map): "), error.getMessage());
    }

    @Test
    void verifyUnknownOrMissingMapIdsAreNotFound() {
        var service = new DefaultMapLayoutService(withMap(mapWith(CHECKPOINT)));

        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.getLayout(null)).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.getLayout("nope")).getStatusCode().value());
    }

    // ---- priority antenna ----

    @Test
    void verifyAStartTemplateNeedsExactlyOnePriorityAntenna() {
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(Tile.createSpawnPoint(1, 1)))), START, "exactly one priority antenna");
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(Tile.createSpawnPoint(1, 1), Tile.createAntenna(0, 4), Tile.createAntenna(0, 5)))), START, "exactly one priority antenna");
    }

    @Test
    void verifyThePriorityAntennaBelongsOnTheStartBoard() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.createAntenna(5, 5)))), GAME, "belongs on the start board");
    }

    @Test
    void verifyThePriorityAntennaCannotShareATileWithASpawnOrAPit() {
        // Full Tile constructor: (x, y, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, checkpoint, pushPanel)
        Tile antennaOnSpawn = new Tile(1, 1, false, null, true, true, null, null, null, null);
        Tile antennaOnPit = new Tile(0, 4, true, null, true, false, null, null, null, null);

        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(antennaOnSpawn))), START, "cannot share a tile");
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(Tile.createSpawnPoint(1, 1), antennaOnPit))), START, "cannot share a tile");
    }
}
