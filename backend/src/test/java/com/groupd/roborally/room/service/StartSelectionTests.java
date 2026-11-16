package com.groupd.roborally.room.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.support.TestBackend;

import com.groupd.roborally.room.exception.RoomFullException;

import com.groupd.roborally.maps.model.MapLayout;

import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;

import com.groupd.roborally.game.service.engine.GameEngine;

import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.service.GameApplicationService;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;

import com.groupd.roborally.game.model.Position;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.*;

class StartSelectionTests {

    @Test
    void verifyReservationsAreExclusiveReleasedAndUsedInGameplay() throws Exception {
        var rooms = TestBackend.createRoomService();
        var room = rooms.createRoom("Host", "host", false, 2);
        rooms.joinRoom(room.roomCode(), "Guest", "guest");
        var position = new Position(1, 8);

        try (var executor = Executors.newFixedThreadPool(2)) {
            List<Callable<Boolean>> choices = List.of(
                    () -> reserve(rooms, room.gameId(), "host", position, room.mapId()),
                    () -> reserve(rooms, room.gameId(), "guest", position, room.mapId()));
            var results = executor.invokeAll(choices);
            assertNotEquals(results.get(0).get(), results.get(1).get());
        }

        rooms.selectStart(room.gameId(), "host", null, room.mapId());
        rooms.selectStart(room.gameId(), "guest", null, room.mapId());
        rooms.selectStart(room.gameId(), "guest", position, room.mapId());
        rooms.selectRobot(room.gameId(), "guest", 2);
        rooms.selectStart(room.gameId(), "host", new Position(1, 1), room.mapId());
        rooms.selectRobot(room.gameId(), "host", 1);

        var started = rooms.startRoom(room.gameId(), "host");
        assertEquals(new Position(1, 1), started.players().getFirst().startPosition());
        assertEquals(position, started.players().getLast().startPosition());
        assertEquals(started, rooms.startRoom(room.gameId(), "host"));

        var state = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine(), COORDINATOR).getGameState(room.gameId(), "guest");
        var guest = state.robots().stream().filter(robot -> robot.playerId().equals("guest")).findFirst().orElseThrow();
        assertEquals(position.x(), guest.x());
        assertEquals(position.y(), guest.y());

        assertStatus(409, () -> rooms.selectStart(room.gameId(), "guest", null, room.mapId()));
        assertStatus(409, () -> rooms.selectMap(room.gameId(), "host", room.mapId()));
    }

    @Test
    void validatesMembershipPositionsMapAndCapacity() {
        var rooms = TestBackend.createRoomService();
        var room = rooms.createRoom("Host", "host");
        rooms.joinRoom(room.roomCode(), "Guest", "guest");

        assertStatus(403, () -> rooms.selectStart(room.gameId(), "outsider", new Position(1, 1), room.mapId()));
        assertStatus(400, () -> rooms.selectStart(room.gameId(), "host", new Position(0, 0), room.mapId()));
        assertStatus(409, () -> rooms.selectStart(room.gameId(), "host", new Position(1, 1), "stale-map"));
        assertStatus(403, () -> rooms.selectMap(room.gameId(), "guest", room.mapId()));
        assertStatus(404, () -> rooms.selectMap(room.gameId(), "host", "missing"));

        rooms.selectStart(room.gameId(), "guest", new Position(1, 1), room.mapId());
        assertEquals(new Position(1, 1), rooms.selectMap(room.gameId(), "host", room.mapId()).players().getLast().startPosition());
        rooms.leaveRoom(room.gameId(), "guest");
        rooms.selectStart(room.gameId(), "host", new Position(1, 1), room.mapId());

        var otherSpawns = List.of(new Position(0, 3), new Position(1, 4), new Position(1, 5), new Position(0, 6), new Position(1, 8));
        for (int i = 0; i < 5; i++) {
            rooms.joinRoom(room.roomCode(), "Player", "p" + i);
            rooms.selectRobot(room.gameId(), "p" + i, (i % 6) + 2);
            rooms.selectStart(room.gameId(), "p" + i, otherSpawns.get(i), room.mapId());
        }
        rooms.selectRobot(room.gameId(), "host", 1);
        assertThrows(RoomFullException.class, () -> rooms.joinRoom(room.roomCode(), "Seventh", "extra"));
        var started = rooms.startRoom(room.gameId(), "host");
        assertEquals(6, started.players().stream().map(player -> player.startPosition()).distinct().count());
    }

    @Test
    void verifyChangingMapClearsReservationsAndChangesThePlayedLayout() {
        var original = new DefaultMapLayoutService().getDefaultLayout();
        var alternate = new MapLayout("test-map", "Test map", original.boards());
        var catalog = new DefaultMapLayoutService() {
            @Override
            public MapLayout getLayout(String id) {
                return "test-map".equals(id) ? alternate : super.getLayout(id);
            }
        };
        var rooms = TestBackend.createRoomService(catalog);
        var room = rooms.createRoom("Host", "host", true);
        rooms.selectStart(room.gameId(), "host", new Position(1, 8), room.mapId());

        var changed = rooms.selectMap(room.gameId(), "host", "test-map");
        assertNull(changed.players().getFirst().startPosition());
        assertStatus(409, () -> rooms.selectStart(room.gameId(), "host", new Position(1, 1), room.mapId()));

        rooms.startRoom(room.gameId(), "host");
        assertEquals(alternate, new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine(), COORDINATOR).getGameState(room.gameId(), "host").layout());
    }

    private boolean reserve(RoomService rooms, java.util.UUID id, String player, Position position, String mapId) {
        try {
            rooms.selectStart(id, player, position, mapId);
            return true;
        } catch (ResponseStatusException conflict) {
            assertEquals(409, conflict.getStatusCode().value());
            return false;
        }
    }

    private void assertStatus(int expected, org.junit.jupiter.api.function.Executable action) {
        assertEquals(expected, assertThrows(ResponseStatusException.class, action).getStatusCode().value());
    }
}
