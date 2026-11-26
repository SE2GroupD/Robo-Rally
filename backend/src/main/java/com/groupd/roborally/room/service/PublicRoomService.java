package com.groupd.roborally.room.service;

import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.PublicRoom;

import java.util.List;
import java.util.UUID;

/** Operations used by the Start Platform to publish and join public rooms. */
public interface PublicRoomService {
    GameRoom setVisibility(UUID gameId, String playerId, boolean publicRoom);

    boolean isPublic(UUID gameId);

    void finishRoom(GameRoom room);

    List<PublicRoom> listPublicRooms(String playerId);

    GameRoom joinPublicRoom(UUID gameId, String playerName, String playerId);

    GameRoom rejoinPublicRoom(UUID gameId, String playerId);
}
