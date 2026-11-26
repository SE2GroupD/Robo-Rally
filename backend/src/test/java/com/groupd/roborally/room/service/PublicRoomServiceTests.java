package com.groupd.roborally.room.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.room.exception.PublicRoomStatusException;
import com.groupd.roborally.room.exception.RoomFullException;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.PublicRoom;
import com.groupd.roborally.room.model.PublicRoomStatus;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.support.InMemoryFinishedPublicRoomRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PublicRoomServiceTests {

    private final RoomService rooms = mock(RoomService.class);
    private final DefaultPublicRoomService publicRooms = new DefaultPublicRoomService(rooms, COORDINATOR, null,
            new InMemoryFinishedPublicRoomRepository());

    @BeforeEach
    void configureCapacity() {
        when(rooms.getRoomCapacity(any(GameRoom.class)))
                .thenAnswer(call -> call.<GameRoom>getArgument(0).maxPlayers());
    }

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
        assertEquals("Host's battle room", publicRooms.listPublicRooms("outsider").getFirst().roomName());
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
    void listingPutsMineFirstAndOrdersOtherRoomsByStatusThenName() {
        GameRoom mine = created("ZZZZZZ", 2, RoomStatus.STARTED, "Zulu");
        GameRoom full = created("BBBBBB", 2, RoomStatus.WAITING, "alpha");
        when(rooms.getRoomCapacity(full)).thenReturn(2);
        GameRoom openFirst = created("AAAAAA", 1, RoomStatus.WAITING, "Alpha");
        GameRoom openSecond = created("CCCCCC", 1, RoomStatus.WAITING, "beta");
        GameRoom started = created("DDDDDD", 1, RoomStatus.STARTED, "started");
        GameRoom finished = created("EEEEEE", 1, RoomStatus.STARTED, "finished");
        publicRooms.finishRoom(finished);
        GameRoom closed = created("FFFFFF", 1, RoomStatus.WAITING, "closed");
        when(rooms.getRoomByGameId(closed.gameId())).thenReturn(null);

        var listed = publicRooms.listPublicRooms("outsider");

        assertEquals(List.of(openFirst, openSecond, full, started, mine, finished).stream().map(GameRoom::gameId).toList(),
                listed.stream().map(PublicRoom::gameId).toList());
        assertEquals(List.of(PublicRoomStatus.OPEN, PublicRoomStatus.OPEN, PublicRoomStatus.FULL,
                        PublicRoomStatus.STARTED, PublicRoomStatus.STARTED, PublicRoomStatus.FINISHED),
                listed.stream().map(PublicRoom::status).toList());
        assertThrows(UnsupportedOperationException.class, () -> listed.remove(0));

        var memberRooms = publicRooms.listPublicRooms(mine.players().getLast().playerId());
        assertEquals(List.of(full, mine, openFirst, openSecond, started, finished).stream().map(GameRoom::gameId).toList(),
                memberRooms.stream().map(PublicRoom::gameId).toList());
        assertTrue(memberRooms.getFirst().mine());
        assertFalse(memberRooms.getLast().mine());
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

        var listed = publicRooms.listPublicRooms("outsider");
        assertEquals(1, listed.size());
        assertEquals(3, listed.getFirst().capacity());
        assertEquals(PublicRoomStatus.FULL, listed.getFirst().status());
    }

    @Test
    void keepsOnlyTheMostRecentFinishesEvenIfOldRoomsStillExist() {
        var roomsInFinishOrder = IntStream.range(0, 16)
                .mapToObj(i -> created("GAME" + i, 1, RoomStatus.STARTED, "Host " + i)).toList();
        roomsInFinishOrder.forEach(publicRooms::finishRoom);
        publicRooms.finishRoom(roomsInFinishOrder.getFirst());

        var listed = publicRooms.listPublicRooms("p0");
        assertEquals(15, listed.size());
        assertEquals(roomsInFinishOrder.getLast().gameId(), listed.getFirst().gameId());
        assertEquals(roomsInFinishOrder.get(1).gameId(), listed.getLast().gameId());
        assertTrue(listed.stream().allMatch(entry -> entry.status() == PublicRoomStatus.FINISHED && !entry.mine()));
    }

    @Test
    void rejectsJoinWithTheCurrentStatusButLetsAMemberRejoinAStartedRoom() {
        GameRoom room = created("AAAAAA", 2, RoomStatus.STARTED, "Host");
        when(rooms.getRoom(room.gameId(), "p1")).thenReturn(room);
        when(rooms.getRoom(room.gameId(), "outsider")).thenThrow(new ResponseStatusException(HttpStatus.FORBIDDEN));

        assertEquals(room, publicRooms.rejoinPublicRoom(room.gameId(), "p1"));
        assertStatus(403, () -> publicRooms.rejoinPublicRoom(room.gameId(), "outsider"));
        assertEquals(PublicRoomStatus.STARTED, assertThrows(PublicRoomStatusException.class,
                () -> publicRooms.joinPublicRoom(room.gameId(), "Guest", "guest")).getRoomStatus());

        publicRooms.finishRoom(room);
        assertEquals(PublicRoomStatus.FINISHED, assertThrows(PublicRoomStatusException.class,
                () -> publicRooms.joinPublicRoom(room.gameId(), "Guest", "guest")).getRoomStatus());
        assertEquals(PublicRoomStatus.FINISHED, assertThrows(PublicRoomStatusException.class,
                () -> publicRooms.rejoinPublicRoom(room.gameId(), "p1")).getRoomStatus());
    }
}
