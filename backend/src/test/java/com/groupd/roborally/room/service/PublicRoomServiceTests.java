package com.groupd.roborally.room.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.room.exception.RoomFullException;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PublicRoomServiceTests {

    private final RoomService rooms = mock(RoomService.class);
    private final DefaultPublicRoomService publicRooms = new DefaultPublicRoomService(rooms, COORDINATOR);

    private static void assertStatus(int expected, Executable action) {
        assertEquals(expected, assertThrows(ResponseStatusException.class, action).getStatusCode().value());
    }

    private static List<RoomPlayer> createPlayers(int count) {
        return IntStream.range(0, count).mapToObj(i -> new RoomPlayer("p" + i, "P" + i, null)).toList();
    }

    /** Publishes a waiting room hosted by "p0", then reports it in the given status. */
    private GameRoom created(String code, int playerCount, RoomStatus status, String hostName) {
        List<RoomPlayer> players = new ArrayList<>(createPlayers(playerCount));
        players.set(0, new RoomPlayer("p0", hostName, null));
        UUID id = UUID.randomUUID();
        when(rooms.getRoom(id, "p0")).thenReturn(new GameRoom(id, code, "p0", players, RoomStatus.WAITING));
        publicRooms.setVisibility(id, "p0", true);
        GameRoom room = new GameRoom(id, code, "p0", players, status);
        when(rooms.getRoomByGameId(id)).thenReturn(room);
        return room;
    }

    @Test
    void publishedRoomsAreNamedAfterTheHost() {
        GameRoom room = created("AAAAAA", 1, RoomStatus.WAITING, "Host");

        assertTrue(publicRooms.isPublic(room.gameId()));
        assertEquals("Host's battle room", publicRooms.listPublicRooms().getFirst().roomName());
    }

    @Test
    void verifyOnlyTheHostOfAWaitingBattleRoomCanChangeVisibility() {
        UUID id = UUID.randomUUID();
        when(rooms.getRoom(id, "guest")).thenReturn(new GameRoom(id, "AAAAAA", "host", createPlayers(1), RoomStatus.WAITING));
        assertStatus(403, () -> publicRooms.setVisibility(id, "guest", true));

        when(rooms.getRoom(id, "host")).thenReturn(new GameRoom(id, "AAAAAA", "host", createPlayers(1), RoomStatus.STARTED));
        assertStatus(409, () -> publicRooms.setVisibility(id, "host", true));

        when(rooms.getRoom(id, "host")).thenReturn(new GameRoom(id, "AAAAAA", "host", createPlayers(1), RoomStatus.WAITING, true));
        assertStatus(409, () -> publicRooms.setVisibility(id, "host", true));
        assertFalse(publicRooms.isPublic(id));
    }

    @Test
    void listingHidesStartedAndClosedRoomsAndSortsByNameThenCode() {
        created("BBBBBB", 2, RoomStatus.WAITING, "alpha");
        created("AAAAAA", 1, RoomStatus.WAITING, "Alpha");
        created("CCCCCC", 1, RoomStatus.WAITING, "beta");
        created("DDDDDD", 1, RoomStatus.STARTED, "started");
        GameRoom closed = created("FFFFFF", 1, RoomStatus.WAITING, "closed");
        when(rooms.getRoomByGameId(closed.gameId())).thenReturn(null);

        var listed = publicRooms.listPublicRooms();

        assertEquals(List.of("AAAAAA", "BBBBBB", "CCCCCC"), listed.stream().map(room -> room.room().roomCode()).toList());
        assertThrows(UnsupportedOperationException.class, () -> listed.remove(0));
    }

    @Test
    void joiningAClosedPublicRoomForgetsIt() {
        GameRoom room = created("AAAAAA", 1, RoomStatus.WAITING, "gone");
        when(rooms.getRoomByGameId(room.gameId())).thenReturn(null);

        assertStatus(404, () -> publicRooms.joinPublicRoom(room.gameId(), "Guest", "guest"));
        assertFalse(publicRooms.isPublic(room.gameId()));
        assertStatus(404, () -> publicRooms.joinPublicRoom(room.gameId(), "Guest", "guest"));
    }

    @Test
    void verifyFullRoomsAreRejectedByTheSharedJoinFlow() {
        GameRoom room = created("AAAAAA", 6, RoomStatus.WAITING, "full");
        when(rooms.joinRoom("AAAAAA", "Guest", "guest")).thenThrow(new RoomFullException(6, 6));
        when(rooms.joinRoom("AAAAAA", "P3", "p3")).thenReturn(room);

        assertThrows(RoomFullException.class, () -> publicRooms.joinPublicRoom(room.gameId(), "Guest", "guest"));
        assertEquals(room, publicRooms.joinPublicRoom(room.gameId(), "P3", "p3"));
    }

    @Test
    void verifyFullRoomsStayListedWithTheirLimit() {
        GameRoom room = created("AAAAAA", 3, RoomStatus.WAITING, "small");
        GameRoom limited = new GameRoom(room.gameId(), room.roomCode(), room.hostPlayerId(), room.players(),
                RoomStatus.WAITING, false, null, 3);
        when(rooms.getRoomByGameId(room.gameId())).thenReturn(limited);

        var listed = publicRooms.listPublicRooms();
        assertEquals(1, listed.size());
        assertEquals(3, listed.getFirst().room().maxPlayers());
    }
}
