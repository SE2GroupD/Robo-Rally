package com.groupd.roborally.config;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GearRotation;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.BoardKind;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class BoardJsonMapperConfigurerTests {
    private final JsonMapper mapper = BoardJsonMapperConfigurer.configure(JsonMapper.builder(), false)
            .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES).build();

    @Test
    void preservesLegacyAliasesAndPublicNames() {
        Tile tile = mapper.readValue("""
                {"x":1,"y":2,"pit":true,"spawn":true,"gearRotation":"COUNTER_CLOCKWISE",
                 "conveyorTile":{"direction":"EAST","express":true},"occupant":"p"}
                """, Tile.class);
        assertTrue(tile.hasPit());
        assertTrue(tile.isSpawnPoint());
        assertTrue(tile.conveyor().isExpress());
        assertEquals(GearRotation.COUNTERCLOCKWISE, tile.gear());
        var json = mapper.readTree(mapper.writeValueAsString(tile));
        assertTrue(json.get("hasPit").asBoolean());
        assertTrue(json.get("isSpawnPoint").asBoolean());
        assertTrue(json.get("conveyor").get("isExpress").asBoolean());
        assertEquals("COUNTERCLOCKWISE", json.get("gear").asString());
        assertEquals("p", json.get("occupyingPlayerId").asString());
        assertFalse(json.has("walls"));
        assertFalse(json.has("pit"));
        assertEquals("\"start\"", mapper.writeValueAsString(BoardKind.START));
        assertEquals(BoardKind.GAME, mapper.readValue("\"game\"", BoardKind.class));
    }

    @Test
    void readsBoardLasersFromTemplatesAndPublishesThem() {
        Tile tile = mapper.readValue("""
                {"x":4,"y":0,"walls":{"north":true},"laser":{"direction":"SOUTH","beams":2}}
                """, Tile.class);

        assertEquals(Direction.SOUTH, tile.laser().direction());
        assertEquals(2, tile.laser().beams());
        assertTrue(tile.walls().north());
        assertNull(tile.rebootToken());
        var json = mapper.readTree(mapper.writeValueAsString(tile));
        assertEquals("SOUTH", json.get("laser").get("direction").asString());
        assertEquals(2, json.get("laser").get("beams").asInt());
        assertFalse(json.has("rebootToken"));
    }

    @Test
    void aTileWithoutALaserHasNoLaserProperty() {
        Tile tile = mapper.readValue("{\"x\":1,\"y\":1}", Tile.class);

        assertNull(tile.laser());
        assertFalse(mapper.readTree(mapper.writeValueAsString(tile)).has("laser"));
    }

    @Test
    void rejectsALaserWithoutAValidBeamCountOrDirection() {
        assertThrows(RuntimeException.class, () -> mapper.readValue(
                "{\"x\":1,\"y\":1,\"laser\":{\"direction\":\"EAST\",\"beams\":0}}", Tile.class));
        assertThrows(RuntimeException.class, () -> mapper.readValue(
                "{\"x\":1,\"y\":1,\"laser\":{\"direction\":\"EAST\",\"beams\":4}}", Tile.class));
        assertThrows(RuntimeException.class, () -> mapper.readValue(
                "{\"x\":1,\"y\":1,\"laser\":{\"beams\":1}}", Tile.class));
    }
}
