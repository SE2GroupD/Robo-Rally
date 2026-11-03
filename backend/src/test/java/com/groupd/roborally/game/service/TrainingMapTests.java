package com.groupd.roborally.game.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.support.TestBackend;

import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;

import com.groupd.roborally.game.service.engine.GameEngine;

import com.groupd.roborally.maps.service.DefaultMapLayoutService;

import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.Position;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;

class TrainingMapTests {

    @Test
    void verifyTrainingAndNewMultiplayerRoomsUseDefaultLayout() {
        var rooms = TestBackend.createRoomService();
        var layouts = new DefaultMapLayoutService();
        var games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine(), COORDINATOR);
        var training = rooms.createRoom("Pilot", "pilot", true);

        assertThrows(ResponseStatusException.class, () -> rooms.joinRoom(training.roomCode(), "Guest", "guest"));
        rooms.selectRobot(training.gameId(), "pilot", 2);
        rooms.startRoom(training.gameId(), "pilot");

        var state = games.getGameState(training.gameId(), "pilot");

        assertEquals(13, state.width());
        assertEquals(10, state.height());
        assertEquals(layouts.getDefaultLayout(), state.layout());
        assertEquals(4, state.totalCheckpoints());
        assertEquals(1, state.robots().getFirst().x());
        assertEquals(1, state.robots().getFirst().y());
        assertTrue(state.tiles().stream().anyMatch(tile -> tile.x() == 10 && tile.y() == 2 && Integer.valueOf(1).equals(tile.checkpointNumber())));

        var multiplayer = rooms.createRoom("Host", "host", false, 2);
        rooms.joinRoom(multiplayer.roomCode(), "Guest", "guest");
        rooms.selectRobot(multiplayer.gameId(), "host", 1);
        rooms.selectRobot(multiplayer.gameId(), "guest", 2);
        rooms.selectStart(multiplayer.gameId(), "host", new Position(1, 1), multiplayer.mapId());
        rooms.selectStart(multiplayer.gameId(), "guest", new Position(1, 8), multiplayer.mapId());
        rooms.startRoom(multiplayer.gameId(), "host");
        var classic = games.getGameState(multiplayer.gameId(), "host");

        assertEquals(13, classic.width());
        assertEquals(10, classic.height());
        assertEquals(layouts.getDefaultLayout(), classic.layout());
    }

    @Test
    void verifyRobotCrossesBoardSeamAndStopsAtTheActualMapEdge() {
        var board = GameMap.createFromLayout(new DefaultMapLayoutService().getDefaultLayout());
        assertEquals(new Position(1, 1), board.getSpawnPositions().getFirst());

        // Row 1 is open from the start board, across the seam at x = 3, to the far edge.
        for (int x = 1; x < 12; x++) {
            assertTrue(board.canMove(new Position(x, 1), Direction.EAST), "blocked at x = " + x);
        }
        assertFalse(board.canMove(new Position(12, 1), Direction.EAST));

        assertEquals(Integer.valueOf(1), board.findCheckpointAt(new Position(10, 2)));
    }
}
