package com.groupd.roborally.config;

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
}
