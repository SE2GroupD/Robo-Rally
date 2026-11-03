package com.groupd.roborally.room.dto.requests;

import com.groupd.roborally.room.dto.response.RoomResponse;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.game.model.Tile;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SelectStartRequestTests {

    private final JsonMapper mapper = JsonMapper.builder().build();

    private SelectStartRequest read(String json) {
        return mapper.readValue(json, SelectStartRequest.class);
    }

    private void assertRejected(String json, String message) {
        var error = assertThrows(DatabindException.class, () -> read(json));
        assertTrue(error.getMessage().contains(message), error.getMessage());
    }

    @Test
    void readsCatalogSelections() {
        assertEquals(new SelectStartRequest(new Position(1, 8), "extra-crispy"),
                read("{\"mapId\":\"extra-crispy\",\"position\":{\"x\":1,\"y\":8}}"));
    }

    @Test
    void verifyIgnoresCoordinatesOutsideThePosition() {
        assertEquals(new SelectStartRequest(null, null), read("{\"x\":2,\"y\":3}"));
    }

    @Test
    void verifyMissingOrNullValuesMeanNoSelection() {
        assertEquals(new SelectStartRequest(null, null), read("{}"));
        assertEquals(new SelectStartRequest(null, null), read("{\"mapId\":null,\"position\":null}"));
    }

    @Test
    void rejectsNonObjectsAndNonStringMapIds() {
        assertRejected("[1,2]", "Start selection must be an object.");
        assertRejected("{\"mapId\":7}", "Map ID must be a string.");
    }

    @Test
    void rejectsPartialCoordinates() {
        assertRejected("{\"position\":{\"x\":2}}", "Start coordinates must be integer x and y values.");
        assertRejected("{\"position\":{\"y\":2}}", "Start coordinates must be integer x and y values.");
    }

    @Test
    void verifyRoomResponseDefaultsToNoStartTilesAndPrivate() {
        var player = new RoomPlayer("host", "Host", 2);
        var room = new GameRoom(UUID.randomUUID(), "ABCDEF", "host", List.of(player), RoomStatus.WAITING, false, "map");

        var plain = RoomResponse.mapToRoomResponse(room, "host");
        var withTiles = RoomResponse.mapToRoomResponse(room, "host", List.of(Tile.createSpawnPoint(1, 1)));

        assertEquals(List.of(), plain.startBoardConfig());
        assertFalse(plain.publicRoom());
        assertEquals("WAITING", plain.status());
        assertEquals("map", plain.mapId());
        assertEquals(List.of(player), plain.players());
        assertEquals(List.of(Tile.createSpawnPoint(1, 1)), withTiles.startBoardConfig());
        assertFalse(withTiles.publicRoom());
    }
}
