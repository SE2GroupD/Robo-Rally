package com.groupd.roborally.room.application;

import com.groupd.roborally.room.domain.GameRoom;

import java.util.List;
import java.util.UUID;

/** Operations used by the Start Platform to publish and join public rooms. */
public interface PublicRoomService {
    record PublicRoom(GameRoom room, String roomName) { }

    GameRoom setVisibility(UUID gameId, String playerId, boolean publicRoom);

    boolean isPublic(UUID gameId);

    List<PublicRoom> listPublicRooms();

    GameRoom joinPublicRoom(UUID gameId, String playerName, String playerId);
}
