package com.groupd.roborally.maps.mapper;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.RebootToken;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.definition.BoardPlacement;
import com.groupd.roborally.maps.model.definition.BoardTemplate;
import com.groupd.roborally.maps.model.definition.CatalogDefinition;
import com.groupd.roborally.maps.model.definition.CatalogDefinitions;
import com.groupd.roborally.maps.model.definition.CheckpointPlacement;
import com.groupd.roborally.maps.model.definition.CourseDefinition;
import com.groupd.roborally.maps.model.definition.RebootTokenPlacement;
import com.groupd.roborally.maps.validation.MapDefinitionValidator;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Reboot tokens are set per course (like checkpoints), on start boards and game boards, and a course can have several. */
class CourseRebootTokenTests {

    private static final String START = "start.json";
    private static final String GAME = "game.json";
    private static final String COURSE = "course.json";

    private static final BoardTemplate START_TEMPLATE =
            new BoardTemplate("start", "Start", BoardKind.START, 3, 10, List.of(Tile.createSpawnPoint(1, 1), Tile.createAntenna(0, 4)));
    private static final BoardTemplate GAME_TEMPLATE =
            new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10, List.of(Tile.createPit(5, 5), Tile.createBlank(1, 1)));
    private static final List<BoardPlacement> BOARDS =
            List.of(new BoardPlacement("s", "start", 0, 0, 0), new BoardPlacement("g", "game", 3, 0, 0));
    private static final CheckpointPlacement CHECKPOINT = new CheckpointPlacement("g", 1, 1, 1);

    private static CatalogDefinitions catalog(BoardTemplate start, BoardTemplate game, List<RebootTokenPlacement> tokens) {
        var course = new CourseDefinition("course", "Course", BOARDS, List.of(CHECKPOINT), tokens);
        return new CatalogDefinitions("catalog.json",
                new CatalogDefinition("course", List.of(START), List.of(GAME), List.of(COURSE)),
                Map.of(START, start, GAME, game), Map.of(COURSE, course));
    }

    private static CatalogDefinitions withTokens(RebootTokenPlacement... tokens) {
        return catalog(START_TEMPLATE, GAME_TEMPLATE, List.of(tokens));
    }

    private static void assertInvalid(CatalogDefinitions loaded, String message) {
        var error = assertThrows(IllegalArgumentException.class, () -> new MapDefinitionValidator().validate(loaded));
        assertTrue(error.getMessage().contains(message), error.getMessage());
    }

    @Test
    void aCourseCanHaveSeveralTokensOnStartAndGameBoards() {
        assertDoesNotThrow(() -> new MapDefinitionValidator().validate(withTokens(
                new RebootTokenPlacement("s", 0, 0, Direction.EAST),
                new RebootTokenPlacement("g", 2, 2, Direction.NORTH),
                new RebootTokenPlacement("g", 8, 8, Direction.WEST))));
    }

    @Test
    void aCourseWithoutTokensIsStillValid() {
        assertDoesNotThrow(() -> new MapDefinitionValidator().validate(withTokens()));
        assertTrue(new CourseDefinition("c", "C", BOARDS, List.of(CHECKPOINT), null).rebootTokens().isEmpty());
    }

    @Test
    void tokensMustBeOnAKnownBoardInsideItWithADirectionOnTheirOwnTile() {
        assertInvalid(withTokens(new RebootTokenPlacement("nope", 1, 1, Direction.EAST)), "unknown board");
        assertInvalid(withTokens(new RebootTokenPlacement("g", 10, 0, Direction.EAST)), "outside its board");
        assertInvalid(withTokens(new RebootTokenPlacement("g", 2, null, Direction.EAST)), "outside its board");
        assertInvalid(withTokens(new RebootTokenPlacement("g", 2, 2, null)), "arrow direction");
        assertInvalid(withTokens(new RebootTokenPlacement("g", 2, 2, Direction.EAST),
                new RebootTokenPlacement("g", 2, 2, Direction.WEST)), "same tile");
        assertInvalid(withTokens(new RebootTokenPlacement("g", 5, 5, Direction.EAST)), "pit");
        assertInvalid(withTokens(new RebootTokenPlacement("s", 0, 4, Direction.EAST)), "antenna");
        assertInvalid(withTokens(new RebootTokenPlacement("g", 1, 1, Direction.EAST)), "checkpoint");
    }

    @Test
    void aCourseCanHaveOnlyOneTokenOnItsStartBoard() {
        assertInvalid(withTokens(new RebootTokenPlacement("s", 0, 0, Direction.EAST),
                new RebootTokenPlacement("s", 2, 2, Direction.EAST)), "only one reboot token on its start board");
    }

    @Test
    void aBoardTemplateCannotCarryATokenAnyMore() {
        var gameWithToken = new BoardTemplate("game", "Game", BoardKind.GAME, 10, 10,
                List.of(Tile.createRebootToken(2, 2, new RebootToken(Direction.EAST)), Tile.createBlank(1, 1)));

        assertInvalid(catalog(START_TEMPLATE, gameWithToken, List.of()), "belong to courses");
    }

    @Test
    void theAssemblerPutsTheTokenOnTheTileOfItsBoard() {
        var course = new CourseDefinition("course", "Course", BOARDS, List.of(CHECKPOINT), List.of(
                new RebootTokenPlacement("s", 0, 0, Direction.SOUTH),
                new RebootTokenPlacement("g", 2, 2, Direction.EAST),
                new RebootTokenPlacement("g", 8, 8, Direction.NORTH)));

        var layout = new MapLayoutAssembler().assemble(course, Map.of("start", START_TEMPLATE, "game", GAME_TEMPLATE));

        var start = layout.boards().get(0);
        var game = layout.boards().get(1);
        assertEquals(Direction.SOUTH, tileAt(start.tiles(), 0, 0).rebootToken().direction());
        assertEquals(Direction.EAST, tileAt(game.tiles(), 2, 2).rebootToken().direction());
        assertEquals(Direction.NORTH, tileAt(game.tiles(), 8, 8).rebootToken().direction());
        assertEquals(1, tileAt(game.tiles(), 1, 1).checkpointNumber()); // checkpoints are unaffected
        assertNull(tileAt(game.tiles(), 5, 5).rebootToken());
        // the shared template is not modified
        assertTrue(GAME_TEMPLATE.tiles().stream().allMatch(tile -> tile.rebootToken() == null));
    }

    private static Tile tileAt(List<Tile> tiles, int x, int y) {
        return tiles.stream().filter(tile -> tile.x() == x && tile.y() == y).findFirst().orElseThrow();
    }
}
