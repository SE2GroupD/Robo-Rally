package com.groupd.roborally.maps.repository;

import com.groupd.roborally.config.BoardJsonMapperConfigurer;

import com.groupd.roborally.maps.model.definition.CatalogDefinitions;

import com.groupd.roborally.maps.validation.MapDefinitionValidator;
import com.groupd.roborally.maps.mapper.MapLayoutAssembler;

import com.groupd.roborally.game.model.Walls;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GearRotation;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.model.Conveyor;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.definition.BoardTemplate;
import com.groupd.roborally.maps.model.definition.CheckpointPlacement;
import com.groupd.roborally.maps.model.definition.MapDefinition;
import com.groupd.roborally.maps.model.definition.BoardPlacement;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.maps.model.MapLayout;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.DeserializationFeature;

import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.jar.JarEntry;
import java.util.jar.JarOutputStream;

import static org.junit.jupiter.api.Assertions.*;

class MapResourceTests {

    @TempDir
    Path directory;

    private final ClasspathMapCatalogRepository loader = new ClasspathMapCatalogRepository();

    @Test
    void everyCatalogMapBuildsAPlayableGameMap() {
        var service = new DefaultMapLayoutService();

        for (var layout : service.getLayouts()) {
            var gameMap = GameMap.createFromLayout(layout);
            assertEquals(layout, gameMap.getLayout());
            assertTrue(gameMap.getFinalCheckpointNumber() > 0, layout.mapId());
        }
    }

    @Test
    void customMapTemplateIsAPlayableUploadWithEveryTileComponent() throws Exception {
        var mapper = BoardJsonMapperConfigurer.configure(JsonMapper.builder(), true)
                .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
                .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .build();
        MapLayout template;
        try (var input = new ClassPathResource("custom-map-template.json").getInputStream()) {
            template = mapper.readValue(input, MapLayout.class);
        }

        var tiles = template.boards().stream().flatMap(board -> board.tiles().stream()).toList();
        assertDoesNotThrow(() -> GameMap.createFromLayout(template));
        assertTrue(tiles.stream().anyMatch(Tile::hasPit));
        assertTrue(tiles.stream().anyMatch(Tile::hasAntenna));
        assertTrue(tiles.stream().anyMatch(Tile::isSpawnPoint));
        assertTrue(tiles.stream().anyMatch(tile -> tile.walls() != null));
        assertTrue(tiles.stream().anyMatch(tile -> tile.checkpointNumber() != null));
        assertTrue(tiles.stream().anyMatch(tile -> tile.gear() != null));
        assertTrue(tiles.stream().anyMatch(tile -> tile.conveyor() != null));
        assertTrue(tiles.stream().anyMatch(tile -> tile.pushPanel() != null));
        assertTrue(tiles.stream().anyMatch(tile -> tile.laser() != null));
        assertTrue(tiles.stream().anyMatch(tile -> tile.rebootToken() != null));
    }

    @Test
    void readsCatalogFromAJarWithoutFilesystemResources() throws Exception {
        var definitions = loader.load("map-catalog.json");
        var paths = new java.util.ArrayList<>(List.of("map-catalog.json"));
        paths.addAll(definitions.templates().keySet());
        paths.addAll(definitions.maps().keySet());
        var jar = directory.resolve("definitions.jar");

        try (var output = new JarOutputStream(Files.newOutputStream(jar))) {
            for (var path : paths) {
                output.putNextEntry(new JarEntry(path));
                try (var input = getClass().getClassLoader().getResourceAsStream(path)) {
                    assertNotNull(input);
                    input.transferTo(output);
                }
                output.closeEntry();
            }
        }

        try (var isolated = new URLClassLoader(new java.net.URL[]{jar.toUri().toURL()}, null)) {
            var service = new DefaultMapLayoutService(new ClasspathMapCatalogRepository(isolated).load("map-catalog.json"));
            assertEquals(new DefaultMapLayoutService().getLayouts(), service.getLayouts());
            assertEquals(List.of(
                    "extra-crispy",
                    "risky-crossing",
                    "burnout",
                    "chop-shop-challenge",
                    "dizzy-highway",
                    "high-octane",
                    "fractionation",
                    "lost-bearings",
                    "gear-stripper",
                    "heavy-merge-area"),
                    service.getLayouts().stream().map(layout -> layout.mapId()).toList());
        }
    }

    @Test
    void verifyMissingAndMalformedResourcesIdentifyTheirFile() throws Exception {
        assertTrue(assertThrows(IllegalArgumentException.class, () -> loader.load("missing.json")).getMessage().contains("missing.json"));
        Files.writeString(directory.resolve("broken.json"), "{ broken");

        try (var isolated = new URLClassLoader(new java.net.URL[]{directory.toUri().toURL()}, null)) {
            assertTrue(assertThrows(IllegalArgumentException.class,
                    () -> new ClasspathMapCatalogRepository(isolated).load("broken.json")).getMessage().contains("broken.json"));
        }
    }

    @Test
    void rejectsMissingFractionalAndStringTileCoordinates() throws Exception {
        Files.writeString(directory.resolve("catalog.json"), """
                {"defaultMapId":"test","startTemplates":[],"boardTemplates":["board.json"],"maps":[]}
                """);

        try (var isolated = new URLClassLoader(new java.net.URL[]{directory.toUri().toURL()}, null)) {
            for (var coordinates : List.of("\"y\":0", "\"x\":0.5,\"y\":0", "\"x\":\"1\",\"y\":0")) {
                Files.writeString(directory.resolve("board.json"), "{\"templateId\":\"test\",\"name\":\"Test\",\"kind\":\"game\",\"width\":10,\"height\":10,\"tiles\":[{" + coordinates + "}]}");
                assertTrue(assertThrows(IllegalArgumentException.class,
                        () -> new ClasspathMapCatalogRepository(isolated).load("catalog.json")).getMessage().contains("board.json"));
            }
        }
    }

    @Test
    void rejectsUnknownTileAndNestedPropertiesWithTheirSourceFile() throws Exception {
        Files.writeString(directory.resolve("catalog.json"), """
                {"defaultMapId":"test","startTemplates":[],"boardTemplates":["board.json"],"maps":[]}
                """);

        var invalidProperties = Map.of(
                "conveyer", "\"conveyer\":{\"direction\":\"EAST\"}",
                "nroth", "\"walls\":{\"nroth\":true}",
                "expresss", "\"conveyor\":{\"direction\":\"EAST\",\"expresss\":true}");

        try (var isolated = new URLClassLoader(new java.net.URL[]{directory.toUri().toURL()}, null)) {
            for (var property : invalidProperties.entrySet()) {
                Files.writeString(directory.resolve("board.json"), """
                        {"templateId":"test","name":"Test","kind":"game","width":10,"height":10,
                         "tiles":[{"x":0,"y":0,%s}]}
                        """.formatted(property.getValue()));

                var error = assertThrows(IllegalArgumentException.class,
                        () -> new ClasspathMapCatalogRepository(isolated).load("catalog.json"));

                assertTrue(error.getMessage().contains("board.json"), error.getMessage());
                assertTrue(error.getMessage().contains(property.getKey()), error.getMessage());
            }
        }
    }

    @Test
    void verifySharedTileModelsStillAcceptUnknownLegacyProperties() {
        var mapper = BoardJsonMapperConfigurer.configure(tools.jackson.databind.json.JsonMapper.builder(), false)
                .disable(tools.jackson.databind.DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
                .enable(tools.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .build();

        var tile = mapper.readValue("""
                {"x":1,"y":2,"legacyTileProperty":true,
                 "walls":{"north":true,"legacyWallProperty":true},
                 "conveyor":{"direction":"EAST","legacyConveyorProperty":true}}
                """, Tile.class);

        assertEquals(1, tile.x());
        assertTrue(tile.walls().north());
        assertEquals(Direction.EAST, tile.conveyor().direction());
    }

    @Test
    void rejectsDuplicateIdsUnknownReferencesAndInvalidCoordinates() {
        var loaded = loader.load("map-catalog.json");
        var source = "maps/extra-crispy.json";
        var original = loaded.maps().get(source);
        var start = original.boards().getFirst();
        var game = original.boards().getLast();

        for (var invalid : List.of(
                new MapDefinition(original.mapId(), original.name(), List.of(start, start), original.checkpoints()),
                new MapDefinition(original.mapId(), original.name(), List.of(start,
                        new BoardPlacement(game.boardId(), "unknown", 3, 0, 0)), original.checkpoints()),
                new MapDefinition(original.mapId(), original.name(), original.boards(), List.of(new CheckpointPlacement(game.boardId(), 10, 0, 1))),
                new MapDefinition(original.mapId(), original.name(), original.boards(), List.of(new CheckpointPlacement("unknown", 0, 0, 1))),
                new MapDefinition(original.mapId(), original.name(), original.boards(), List.of(
                        new CheckpointPlacement(game.boardId(), 0, 0, 1), new CheckpointPlacement(game.boardId(), 1, 0, 1))))) {
            var maps = new LinkedHashMap<>(loaded.maps());
            maps.put(source, invalid);
            assertInvalid(new CatalogDefinitions(loaded.source(), loaded.catalog(), loaded.templates(), maps), source);
        }

        var duplicateMaps = new LinkedHashMap<>(loaded.maps());
        duplicateMaps.put("duplicate.json", original);
        assertInvalid(new CatalogDefinitions(loaded.source(), loaded.catalog(), loaded.templates(), duplicateMaps), "duplicate.json");

        var templateSource = "boardtemplates/4a.json";
        for (var invalid : List.of(
                new BoardTemplate("4a", "4A", BoardKind.GAME, 9, 10, List.of()),
                new BoardTemplate("4a", "4A", BoardKind.GAME, 10, 10, List.of(Tile.createBlank(-1, 0))),
                new BoardTemplate("4a", "4A", BoardKind.GAME, 10, 10, List.of(Tile.createBlank(0, 0), Tile.createBlank(0, 0))),
                new BoardTemplate("4a", "4A", BoardKind.GAME, 10, 10, List.of(Tile.createCheckpoint(0, 0, 1))))) {
            var templates = new LinkedHashMap<>(loaded.templates());
            templates.put(templateSource, invalid);
            assertInvalid(new CatalogDefinitions(loaded.source(), loaded.catalog(), templates, loaded.maps()), templateSource);
        }

        var duplicateTemplates = new LinkedHashMap<>(loaded.templates());
        duplicateTemplates.put("duplicate.json", loaded.templates().get(templateSource));
        assertInvalid(new CatalogDefinitions(loaded.source(), loaded.catalog(), duplicateTemplates, loaded.maps()), "duplicate.json");
    }

    @Test
    void checkpointsOverlayTerrainWithoutMutatingSharedTemplatesOrLocalDirections() {
        var terrain = new Tile(1, 2, false, new Walls(true, false, false, false), false, false,
                GearRotation.CLOCKWISE, new Conveyor(Direction.EAST, false), null, null);
        var template = new BoardTemplate("shared", "Shared", BoardKind.GAME, 10, 10, List.of(terrain));
        var assembler = new MapLayoutAssembler();

        for (int rotation : List.of(0, 90, 180, 270)) {
            var map = new MapDefinition("map-" + rotation, "Map",
                    List.of(new BoardPlacement("board", "shared", -10, 0, rotation)),
                    List.of(new CheckpointPlacement("board", 1, 2, 1)));
            var placed = assembler.assemble(map, Map.of("shared", template)).boards().getFirst();
            var combined = placed.tiles().getFirst();

            assertEquals(rotation, placed.rotation());
            assertEquals(1, combined.checkpointNumber());
            assertEquals(terrain.walls(), combined.walls());
            assertEquals(terrain.conveyor(), combined.conveyor());
            assertEquals(terrain.gear(), combined.gear());
            assertEquals(new Position(1, 2), new Position(combined.x(), combined.y()));
            assertEquals(List.of(terrain), template.tiles());
            assertNull(template.tiles().getFirst().checkpointNumber());
        }
    }

    private void assertInvalid(CatalogDefinitions definitions, String source) {
        var error = assertThrows(IllegalArgumentException.class, () -> new MapDefinitionValidator().validate(definitions));
        assertTrue(error.getMessage().contains(source), error.getMessage());
    }
}
