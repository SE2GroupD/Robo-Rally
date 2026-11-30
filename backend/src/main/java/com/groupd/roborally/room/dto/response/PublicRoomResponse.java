package com.groupd.roborally.room.dto.response;

import com.groupd.roborally.room.model.PublicRoom;
import com.groupd.roborally.room.model.PublicRoomStatus;

import java.util.UUID;

public record PublicRoomResponse(
        UUID gameId,
        String roomName,
        String hostPlayerName,
        int playerCount,
        int maxPlayers,
        PublicRoomStatus status,
        boolean mine) {
    public static PublicRoomResponse mapToPublicRoomResponse(PublicRoom room) {
        return new PublicRoomResponse(room.gameId(), room.roomName(), room.hostPlayerName(), room.playerCount(),
                room.capacity(), room.status(), room.mine());
    }
}
