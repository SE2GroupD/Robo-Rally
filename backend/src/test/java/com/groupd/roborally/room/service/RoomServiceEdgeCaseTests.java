package com.groupd.roborally.room.service;

import com.groupd.roborally.support.TestBackend;

import com.groupd.roborally.room.exception.RoomFullException;

import com.groupd.roborally.maps.service.DefaultMapLayoutService;

import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.model.PlacedBoard;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

class RoomServiceEdgeCaseTests {

    private final DefaultRoomService rooms = TestBackend.createRoomService();

    private static void assertStatus(int expected, Executable action) {
        assertEquals(expected, assertThrows(ResponseStatusException.class, action).getStatusCode().value());
    }

    @Test
    void generatedCodesThatAreAlreadyInUseAreRedrawn() {
        // Draws "AAAAAA" twice, then "BBBBBB".
        var draws = new ArrayDeque<>(Collections.nCopies(12, 0));
        draws.addAll(Collections.nCopies(6, 1));
        ReflectionTestUtils.setField(rooms, "random", new SecureRandom() {
            @Override
            public int nextInt(int bound) {
                return draws.removeFirst();
            }
        });

        assertEquals("AAAAAA", rooms.createRoom("First", "first").roomCode());
        assertEquals("BBBBBB", rooms.createRoom("Second", "second").roomCode());
    }

    @Test
    void joiningTwiceIsIdempotent() {
        GameRoom room = rooms.createRoom("Host", "host");
        GameRoom joined = rooms.joinRoom(room.roomCode(), "Guest", "guest");

        assertSame(joined, rooms.joinRoom(room.roomCode(), "Guest again", "guest"));
        assertEquals(2, rooms.getRoom(room.gameId(), "host").players().size());
    }

    @Test
    void verifyRoomsAreFullWhenEveryStartTileIsTaken() {
        GameRoom room = rooms.createRoom("Host", "host");
        for (int i = 1; i < 6; i++) {
            rooms.joinRoom(room.roomCode(), "Guest " + i, "guest-" + i);
        }

        assertThrows(RoomFullException.class, () -> rooms.joinRoom(room.roomCode(), "Late", "late"));
    }

    @Test
    void verifyMissingPlayerIdIsForbidden() {
        GameRoom room = rooms.createRoom("Host", "host");

        assertStatus(403, () -> rooms.getRoom(room.gameId(), null));
    }

    @Test
    void verifyLookupByGameIdReturnsNullForUnknownGames() {
        GameRoom room = rooms.createRoom("Host", "host");

        assertEquals(room, rooms.getRoomByGameId(room.gameId()));
        assertNull(rooms.getRoomByGameId(UUID.randomUUID()));
    }

    @Test
    void verifyTrainingStartKeepsAChosenTileAndDefaultsTheRobot() {
        GameRoom room = rooms.createRoom("Solo", "solo", true);
        Tile last = rooms.getStartTiles(room).getLast();
        Position chosen = new Position(last.x(), last.y());
        rooms.selectStart(room.gameId(), "solo", chosen, room.mapId());

        GameRoom started = rooms.startRoom(room.gameId(), "solo");

        RoomPlayer solo = started.players().getFirst();
        assertEquals(chosen, solo.startPosition());
        assertEquals(1, solo.avatarId());
        assertEquals(RoomStatus.STARTED, started.status());
    }

    @Test
    void verifyTrainingStartKeepsAChosenRobot() {
        GameRoom room = rooms.createRoom("Solo", "solo", true);
        rooms.selectRobot(room.gameId(), "solo", 4);

        assertEquals(4, rooms.startRoom(room.gameId(), "solo").players().getFirst().avatarId());
    }

    @Test
    void verifyRobotChoicesAreValidatedAndExclusive() {
        GameRoom room = rooms.createRoom("Host", "host");
        rooms.joinRoom(room.roomCode(), "Guest", "guest");

        assertStatus(400, () -> rooms.selectRobot(room.gameId(), "host", 0));
        assertStatus(400, () -> rooms.selectRobot(room.gameId(), "host", 7));

        rooms.selectRobot(room.gameId(), "host", 3);
        assertStatus(409, () -> rooms.selectRobot(room.gameId(), "guest", 3));
        assertEquals(3, rooms.selectRobot(room.gameId(), "host", 3).players().getFirst().avatarId());
        assertEquals(5, rooms.selectRobot(room.gameId(), "guest", 5).players().getLast().avatarId());
    }

    @Test
    void verifyRobotCannotChangeAfterTheGameStarts() {
        GameRoom room = rooms.createRoom("Solo", "solo", true);
        rooms.startRoom(room.gameId(), "solo");

        assertStatus(409, () -> rooms.selectRobot(room.gameId(), "solo", 2));
        assertStatus(409, () -> rooms.selectStart(room.gameId(), "solo", null, room.mapId()));
    }

    @Test
    void startSelectionNeedsTheDisplayedMap() {
        GameRoom room = rooms.createRoom("Host", "host");

        assertStatus(409, () -> rooms.selectStart(room.gameId(), "host", new Position(1, 1), null));
        assertStatus(409, () -> rooms.selectStart(room.gameId(), "host", new Position(1, 1), "another-map"));
    }

    @Test
    void mapWithTooFewStartTilesIsRejected() {
        MapLayout oneSpawn = new MapLayout("tiny", "Tiny", List.of(
                new PlacedBoard("start", BoardKind.START, 0, 0, 0, List.of(Tile.createSpawnPoint(1, 1), Tile.createAntenna(0, 4))),
                new PlacedBoard("game", BoardKind.GAME, 3, 0, 0, List.of(Tile.createCheckpoint(1, 1, 1)))));
        var catalog = new DefaultMapLayoutService() {
            @Override
            public MapLayout getLayout(String id) {
                return "tiny".equals(id) ? oneSpawn : super.getLayout(id);
            }
        };
        var service = TestBackend.createRoomService(catalog);
        GameRoom room = service.createRoom("Host", "host");
        service.joinRoom(room.roomCode(), "Guest", "guest");

        assertStatus(409, () -> service.selectMap(room.gameId(), "host", "tiny"));
        assertEquals(room.mapId(), service.getRoom(room.gameId(), "host").mapId());
    }
}
