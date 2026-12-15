package com.groupd.roborally.room.service;

import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.profile.dto.response.ProfileResponse;
import com.groupd.roborally.profile.service.ProfileService;
import com.groupd.roborally.room.messaging.RoomAccessRevoker;
import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FavouriteRobotRoomTests {
    private final ProfileService profiles = mock(ProfileService.class);
    private final DefaultRoomService rooms = new DefaultRoomService(new DefaultMapLayoutService(),
            new InMemoryRoomRepository(), mock(RoomEventPublisher.class), new RoomCoordinator(),
            mock(RoomAccessRevoker.class), profiles);

    @Test
    void hostAndGuestGetAvailableFavouritesAndCanChangeThem() {
        when(profiles.getProfile("host")).thenReturn(new ProfileResponse(3, null, null));
        when(profiles.getProfile("guest")).thenReturn(new ProfileResponse(5, null, null));
        var room = rooms.createRoom("Host", "host");
        assertEquals(3, room.players().getFirst().avatarId());
        room = rooms.joinRoom(room.roomCode(), "Guest", "guest");
        assertEquals(5, room.players().get(1).avatarId());
        room = rooms.selectRobot(room.gameId(), "guest", 6);
        assertEquals(6, room.players().get(1).avatarId());
        assertEquals(6, rooms.joinRoom(room.roomCode(), "Guest", "guest").players().get(1).avatarId());
    }

    @Test
    void takenFavouriteIsLeftUnselectedWithoutChangingExistingPlayer() {
        when(profiles.getProfile("host")).thenReturn(new ProfileResponse(2, null, null));
        when(profiles.getProfile("guest")).thenReturn(new ProfileResponse(2, null, null));
        var room = rooms.createRoom("Host", "host");
        room = rooms.joinRoom(room.roomCode(), "Guest", "guest");
        assertEquals(2, room.players().getFirst().avatarId());
        assertNull(room.players().get(1).avatarId());
        assertEquals(4, rooms.selectRobot(room.gameId(), "guest", 4).players().get(1).avatarId());
    }

    @Test
    void missingOrUnavailableProfileDoesNotPreventJoining() {
        when(profiles.getProfile("host")).thenReturn(new ProfileResponse(null, null, null));
        when(profiles.getProfile("guest")).thenThrow(new IllegalStateException("profile unavailable"));
        var room = rooms.createRoom("Host", "host");
        assertNull(room.players().getFirst().avatarId());
        assertNull(rooms.joinRoom(room.roomCode(), "Guest", "guest").players().get(1).avatarId());
    }
}
