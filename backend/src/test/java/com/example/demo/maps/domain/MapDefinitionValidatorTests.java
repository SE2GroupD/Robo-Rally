package com.example.demo.maps.domain;

import com.example.demo.maps.infrastructure.MapResourceLoader;

import com.example.demo.game.domain.Conveyor;
import com.example.demo.game.domain.Direction;
import com.example.demo.game.domain.PushPanel;
import com.example.demo.game.domain.Tile;
import com.example.demo.maps.domain.definition.BoardPlacement;
import com.example.demo.maps.domain.definition.BoardTemplate;
import com.example.demo.maps.domain.definition.CatalogDefinition;
import com.example.demo.maps.domain.definition.CheckpointPlacement;
import com.example.demo.maps.domain.definition.CourseDefinition;
import com.example.demo.maps.application.MapLayoutService;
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
    private static final String COURSE = "course.json";

    private static final BoardTemplate START_TEMPLATE =
            new BoardTemplate("start", "Start", BoardKind.START, 3, 10, List.of(Tile.spawnPoint(1, 1), Tile.antenna(0, 4)));
    private static final BoardTemplate GAME_TEMPLATE =
            new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                    List.of(Tile.pit(5, 5), Tile.blank(1, 1), Tile.pit(1, 2)));
    private static final BoardPlacement START_PLACEMENT = new BoardPlacement("s", "start", 0, 0, 0);
    private static final BoardPlacement GAME_PLACEMENT = new BoardPlacement("g", "game", 3, 0, 0);
    private static final CheckpointPlacement CHECKPOINT = new CheckpointPlacement("g", 1, 1, 1);

    private static MapResourceLoader.LoadedCatalog catalog(String defaultMapId, BoardTemplate start, BoardTemplate game, CourseDefinition course) {
        return new MapResourceLoader.LoadedCatalog("catalog.json",
                new CatalogDefinition(defaultMapId, List.of(START), List.of(GAME), List.of(COURSE)),
                Map.of(START, start, GAME, game),
                Map.of(COURSE, course));
    }

    private static CourseDefinition course(List<BoardPlacement> boards, List<CheckpointPlacement> checkpoints) {
        return new CourseDefinition("course", "Course", boards, checkpoints);
    }

    private static CourseDefinition courseWith(CheckpointPlacement... checkpoints) {
        return course(List.of(START_PLACEMENT, GAME_PLACEMENT), List.of(checkpoints));
    }

    private static CourseDefinition courseWith(BoardPlacement game) {
        return course(List.of(START_PLACEMENT, game), List.of(CHECKPOINT));
    }

    private static MapResourceLoader.LoadedCatalog withStart(BoardTemplate start) {
        return catalog("course", start, GAME_TEMPLATE, courseWith(CHECKPOINT));
    }

    private static MapResourceLoader.LoadedCatalog withGame(BoardTemplate game) {
        return catalog("course", START_TEMPLATE, game, courseWith(CHECKPOINT));
    }

    private static MapResourceLoader.LoadedCatalog withCourse(CourseDefinition course) {
        return catalog("course", START_TEMPLATE, GAME_TEMPLATE, course);
    }

    private static void assertInvalid(MapResourceLoader.LoadedCatalog loaded, String source, String message) {
        var error = assertThrows(IllegalArgumentException.class, () -> new MapDefinitionValidator().validate(loaded));
        assertTrue(error.getMessage().startsWith(source + ": "), error.getMessage());
        assertTrue(error.getMessage().contains(message), error.getMessage());
    }

    @Test
    void minimalCatalogIsValidAndBuildsALayout() {
        var loaded = withCourse(courseWith(CHECKPOINT));

        assertDoesNotThrow(() -> new MapDefinitionValidator().validate(loaded));
        var service = new MapLayoutService(loaded);
        assertEquals("course", service.getDefaultLayout().id());
        assertEquals(List.of(service.getDefaultLayout()), service.getLayouts());
    }

    @Test
    void templatesNeedIdNameKindAndCorrectDimensions() {
        assertInvalid(withGame(new BoardTemplate(null, "Game", BoardKind.GAME, 10, 10, List.of())), GAME, "needs an ID and name");
        assertInvalid(withGame(new BoardTemplate("game", " ", BoardKind.GAME, 10, 10, List.of())), GAME, "needs an ID and name");
        assertInvalid(withGame(new BoardTemplate("game", "Game", null, 10, 10, List.of())), GAME, "needs a kind");
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 9, List.of())), GAME, "invalid dimensions");
    }

    @Test
    void templateKindMustMatchTheCatalogList() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.START, 3, 10, List.of(Tile.spawnPoint(0, 0)))),
                GAME, "wrong catalog kind");
    }

    @Test
    void spawnsMustBeOnStartBoardsAwayFromPits() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10, List.of(Tile.spawnPoint(0, 0)))),
                GAME, "Spawn tiles must be on a start board");
        Tile spawnOnPit = new Tile(0, 0, true, null, false, true, null, null, null, null);
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10, List.of(spawnOnPit))),
                START, "without a pit");
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10, List.of(Tile.pit(0, 0)))),
                START, "Start template needs spawn tiles");
    }

    @Test
    void beltsAndPushPanelsNeedADirection() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.conveyorTile(0, 0, new Conveyor(null))))), GAME, "Conveyor direction is required");
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.pushPanelTile(0, 0, new PushPanel(null, List.of(1)))))), GAME, "Push panel direction is required");
        assertDoesNotThrow(() -> new MapDefinitionValidator().validate(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.pushPanelTile(0, 0, new PushPanel(Direction.EAST, List.of(1))))))));
    }

    @Test
    void coursesNeedIdNameAndCompletePlacements() {
        assertInvalid(withCourse(new CourseDefinition(null, "Course", List.of(), List.of())), COURSE, "Course needs an ID and name");
        assertInvalid(withCourse(new CourseDefinition("course", "", List.of(), List.of())), COURSE, "Course needs an ID and name");
        assertInvalid(withCourse(courseWith(new BoardPlacement("", "game", 3, 0, 0))), COURSE, "unique nonempty board IDs");
        assertInvalid(withCourse(courseWith(new BoardPlacement("g", "game", null, 0, 0))), COURSE, "needs x and y");
        assertInvalid(withCourse(courseWith(new BoardPlacement("g", "game", 3, null, 0))), COURSE, "needs x and y");
        assertInvalid(withCourse(courseWith(new BoardPlacement("g", "game", 3, 0, null))), COURSE, "Invalid rotation");
        assertInvalid(withCourse(courseWith(new BoardPlacement("g", "game", 3, 0, 45))), COURSE, "Invalid rotation");
    }

    @Test
    void checkpointsMustBeOnGameBoardsInsideAndOffPits() {
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("s", 1, 1, 1))), COURSE, "must be on game boards");
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", null, 1, 1))), COURSE, "outside its board");
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", 1, null, 1))), COURSE, "outside its board");
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", 1, -1, 1))), COURSE, "outside its board");
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", 1, 10, 1))), COURSE, "outside its board");
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", 5, 5, 1))), COURSE, "cannot occupy a pit");
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", 1, 2, 1))), COURSE, "cannot occupy a pit");
    }

    @Test
    void checkpointNumbersArePositiveUniqueAndConsecutive() {
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", 1, 1, null))), COURSE, "positive and unique");
        assertInvalid(withCourse(courseWith(new CheckpointPlacement("g", 1, 1, 0))), COURSE, "positive and unique");
        assertInvalid(withCourse(courseWith(CHECKPOINT, new CheckpointPlacement("g", 1, 1, 2))), COURSE, "same tile");
        assertInvalid(withCourse(courseWith(CHECKPOINT, new CheckpointPlacement("g", 2, 2, 3))), COURSE, "consecutive from 1");
        assertInvalid(withCourse(courseWith()), COURSE, "at least one checkpoint");
    }

    @Test
    void defaultMapMustBeARegisteredCourse() {
        assertInvalid(catalog("missing", START_TEMPLATE, GAME_TEMPLATE, courseWith(CHECKPOINT)),
                "catalog.json", "Default map must reference a registered course");
    }

    @Test
    void layoutServiceNamesTheCourseWhoseGeometryIsInvalid() {
        // Valid definitions, but the game board does not touch the start board.
        var detached = withCourse(courseWith(new BoardPlacement("g", "game", 5, 0, 0)));

        var error = assertThrows(IllegalArgumentException.class, () -> new MapLayoutService(detached));

        assertTrue(error.getMessage().startsWith("course.json (course): "), error.getMessage());
    }

    @Test
    void unknownOrMissingMapIdsAreNotFound() {
        var service = new MapLayoutService(withCourse(courseWith(CHECKPOINT)));

        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.getLayout(null)).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.getLayout("nope")).getStatusCode().value());
    }

    // ---- priority antenna ----

    @Test
    void aStartTemplateNeedsExactlyOnePriorityAntenna() {
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(Tile.spawnPoint(1, 1)))), START, "exactly one priority antenna");
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(Tile.spawnPoint(1, 1), Tile.antenna(0, 4), Tile.antenna(0, 5)))), START, "exactly one priority antenna");
    }

    @Test
    void thePriorityAntennaBelongsOnTheStartBoard() {
        assertInvalid(withGame(new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.antenna(5, 5)))), GAME, "belongs on the start board");
    }

    @Test
    void thePriorityAntennaCannotShareATileWithASpawnOrAPit() {
        // Full Tile constructor: (x, y, hasPit, walls, hasAntenna, isSpawnPoint, gear, conveyor, checkpoint, pushPanel)
        Tile antennaOnSpawn = new Tile(1, 1, false, null, true, true, null, null, null, null);
        Tile antennaOnPit = new Tile(0, 4, true, null, true, false, null, null, null, null);

        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(antennaOnSpawn))), START, "cannot share a tile");
        assertInvalid(withStart(new BoardTemplate("start", "Start", BoardKind.START, 3, 10,
                List.of(Tile.spawnPoint(1, 1), antennaOnPit))), START, "cannot share a tile");
    }
}
