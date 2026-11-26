package com.groupd.roborally.room.service;

import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.room.messaging.RoomAccessRevoker;
import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import com.groupd.roborally.support.InMemoryFinishedPublicRoomRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

/** Members hear about every change they can see, and about nothing that did not happen. */
class RoomUpdatedEventTests {
    private final RoomEventPublisher publisher = mock(RoomEventPublisher.class);
    private final DefaultRoomService rooms = new DefaultRoomService(new DefaultMapLayoutService(),
            new InMemoryRoomRepository(), publisher, new RoomCoordinator(), mock(RoomAccessRevoker.class));

    private GameRoom roomWithGuest() {
        GameRoom room = rooms.createRoom("Host", "host", false, 2);
        rooms.joinRoom(room.roomCode(), "Guest", "guest");
        clearInvocations(publisher);
        return room;
    }

    @Test
    void creatingARoomHasNobodyToTell() {
        rooms.createRoom("Host", "host", false, 2);
        verify(publisher, never()).publishRoomUpdated(any());
    }

    @Test
    void joiningTellsTheRoomOnce() {
        GameRoom room = rooms.createRoom("Host", "host", false, 2);
        rooms.joinRoom(room.roomCode(), "Guest", "guest");
        verify(publisher, times(1)).publishRoomUpdated(room.gameId());
    }

    @Test
    void joiningAgainChangesNothingSoNobodyIsTold() {
        GameRoom room = roomWithGuest();
        rooms.joinRoom(room.roomCode(), "Guest", "guest");
        verify(publisher, never()).publishRoomUpdated(any());
    }

    @Test
    void leavingAndBeingKickedBothTellTheRemainingPlayers() {
        GameRoom room = roomWithGuest();
        rooms.leaveRoom(room.gameId(), "guest");
        verify(publisher, times(1)).publishRoomUpdated(room.gameId());

        rooms.joinRoom(room.roomCode(), "Guest", "guest");
        clearInvocations(publisher);
        rooms.kickPlayer(room.gameId(), "host", "guest", null);
        verify(publisher, times(1)).publishRoomUpdated(room.gameId());
    }

    @Test
    void theHostClosingTheRoomTellsTheMembersOnce() {
        GameRoom room = roomWithGuest();
        rooms.leaveRoom(room.gameId(), "host");
        verify(publisher, times(1)).publishRoomUpdated(room.gameId());
    }

    @Test
    void roomChangesAlsoTellPeopleBrowsingPublicRooms() {
        GameRoom room = rooms.createRoom("Host", "host", false, 2);
        verify(publisher, never()).publishPublicRoomsChanged();
        rooms.joinRoom(room.roomCode(), "Guest", "guest");
        verify(publisher, times(1)).publishPublicRoomsChanged();
        rooms.leaveRoom(room.gameId(), "host");
        verify(publisher, times(2)).publishPublicRoomsChanged();
    }

    @Test
    void changingVisibilityTellsPeopleBrowsingPublicRooms() {
        var publicRooms = new DefaultPublicRoomService(rooms, new RoomCoordinator(), publisher,
                new InMemoryFinishedPublicRoomRepository());
        GameRoom room = rooms.createRoom("Host", "host", false, 2);
        publicRooms.setVisibility(room.gameId(), "host", true);
        publicRooms.setVisibility(room.gameId(), "host", false);
        verify(publisher, times(2)).publishPublicRoomsChanged();
        assertThrows(ResponseStatusException.class, () -> publicRooms.setVisibility(room.gameId(), "intruder", true));
        verify(publisher, times(2)).publishPublicRoomsChanged();
    }

    @Test
    void everySetupChoiceTellsTheRoom() {
        GameRoom room = roomWithGuest();
        var spawn = rooms.createGameMap(room).getSpawnPositions().getFirst();

        rooms.selectRobot(room.gameId(), "host", 1);
        rooms.selectStart(room.gameId(), "host", spawn, room.mapId());
        rooms.setRobotName(room.gameId(), "host", "Sparky");
        rooms.setMaxPlayers(room.gameId(), "host", 3);

        verify(publisher, times(4)).publishRoomUpdated(room.gameId());
    }

    @Test
    void aRefusedChangeTellsNobody() {
        GameRoom room = roomWithGuest();
        assertThrows(ResponseStatusException.class, () -> rooms.selectRobot(room.gameId(), "host", 99));
        assertThrows(ResponseStatusException.class, () -> rooms.setMaxPlayers(room.gameId(), "guest", 3));
        verify(publisher, never()).publishRoomUpdated(any());
    }

    @Test
    void startingTellsTheRoomOnlyTheFirstTime() {
        GameRoom room = roomWithGuest();
        var spawns = rooms.createGameMap(room).getSpawnPositions();
        rooms.selectRobot(room.gameId(), "host", 1);
        rooms.selectRobot(room.gameId(), "guest", 2);
        rooms.selectStart(room.gameId(), "host", spawns.get(0), room.mapId());
        rooms.selectStart(room.gameId(), "guest", spawns.get(1), room.mapId());
        clearInvocations(publisher);

        rooms.startRoom(room.gameId(), "host");
        rooms.startRoom(room.gameId(), "host");

        verify(publisher, times(1)).publishRoomUpdated(room.gameId());
    }
}
