package com.groupd.roborally.room.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.game.service.ActiveGameStatus;
import com.groupd.roborally.game.service.GameService;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.model.GameRoom;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RoomLifecycleServiceTests {
    private final RoomService rooms = mock(RoomService.class);
    private final GameService games = mock(GameService.class);
    private final PublicRoomService publicRooms = mock(PublicRoomService.class);
    private final RoomLifecycleService lifecycle = new RoomLifecycleService(rooms, games, publicRooms, COORDINATOR);
    private final UUID id = UUID.randomUUID();
    private final GameRoom room = new GameRoom(id, "ABCDEF", "host", List.of(), RoomStatus.STARTED);

    @Test
    void verifyHostClosesGameAfterLeavingLobby() {
        when(rooms.getRoom(id, "host")).thenReturn(room);
        lifecycle.leave(id, "host");
        var order = inOrder(rooms, games);
        order.verify(games).ensureSessionStarted(id, "host");
        order.verify(games).endGame(id);
        order.verify(rooms).leaveRoom(id, "host");
        verify(games, never()).removePlayer(any(), any());
        verify(publicRooms).finishRoom(room);
    }

    @Test
    void verifyGuestOnlyRemovesTheirOwnPlayer() {
        when(rooms.getRoom(id, "guest")).thenReturn(room);
        lifecycle.leave(id, "guest");
        verify(rooms).leaveRoom(id, "guest");
        verify(games).removePlayer(id, "guest");
        verify(games, never()).endGame(any());
        verifyNoInteractions(publicRooms);
    }

    @Test
    void rejectedKickNeverChangesActiveGame() {
        when(rooms.getRoom(id, "guest")).thenReturn(room);
        when(rooms.kickPlayer(id, "guest", "host", null)).thenThrow(new IllegalStateException("not host"));
        assertThrows(IllegalStateException.class, () -> lifecycle.kick(id, "guest", "host", null));
        verifyNoInteractions(games);
    }

    @Test
    void listActiveRoomsFiltersFinishedSessionsAndOrdersPausedSoonestFirst() {
        UUID runningId = UUID.randomUUID();
        UUID pausedLaterId = UUID.randomUUID();
        UUID pausedSoonerId = UUID.randomUUID();
        UUID finishedId = UUID.randomUUID();

        var running = new GameRoom(runningId, "RUN001", "host", List.of(), RoomStatus.STARTED);
        var pausedLater = new GameRoom(pausedLaterId, "PAU002", "host", List.of(), RoomStatus.STARTED);
        var pausedSooner = new GameRoom(pausedSoonerId, "PAU001", "host", List.of(), RoomStatus.STARTED);
        var finished = new GameRoom(finishedId, "FIN001", "host", List.of(), RoomStatus.STARTED);

        when(rooms.findActiveRoomsForPlayer("host")).thenReturn(List.of(running, pausedLater, finished, pausedSooner));
        when(games.getActiveGameStatus(runningId)).thenReturn(ActiveGameStatus.NOT_STARTED);
        when(games.getActiveGameStatus(pausedLaterId)).thenReturn(new ActiveGameStatus(false, true, Instant.ofEpochSecond(2000)));
        when(games.getActiveGameStatus(pausedSoonerId)).thenReturn(new ActiveGameStatus(false, true, Instant.ofEpochSecond(1000)));
        when(games.getActiveGameStatus(finishedId)).thenReturn(new ActiveGameStatus(true, false, null));

        var active = lifecycle.listActiveRooms("host");
        assertEquals(List.of(pausedSoonerId, pausedLaterId, runningId), active.stream().map(entry -> entry.room().gameId()).toList());
        assertTrue(active.get(0).paused());
        assertEquals(Instant.ofEpochSecond(1000), active.get(0).pauseEndsAt());
        assertFalse(active.get(2).paused());
    }
}
