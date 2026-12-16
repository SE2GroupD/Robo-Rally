package com.groupd.roborally.room.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.ReservedRobotName;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.game.model.Tile;

import java.util.List;
import java.util.UUID;

public record RoomResponse(
        UUID gameId,
        String roomCode,
        String playerId,
        String hostPlayerId,
        String status,
        List<RoomPlayer> players,
        String mapId,
        List<Tile> startBoardConfig,
        boolean publicRoom,
        int maxPlayers,
        List<ReservedRobotName> reservedRobotNames,
        boolean wormInStartingDecks,
        boolean trojanHorseInStartingDecks,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean training,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean paused,
        @JsonInclude(JsonInclude.Include.NON_NULL) Long pauseEndsAtEpochMs) {

    public static RoomResponse mapToRoomResponse(GameRoom room, String securePlayerId) {
        return mapToRoomResponse(room, securePlayerId, List.of());
    }

    public static RoomResponse mapToRoomResponse(GameRoom room, String securePlayerId, List<Tile> startBoardConfig) {
        return mapToRoomResponse(room, securePlayerId, startBoardConfig, false);
    }

    public static RoomResponse mapToRoomResponse(GameRoom room, String securePlayerId, List<Tile> startBoardConfig, boolean publicRoom) {
        return mapToRoomResponse(room, securePlayerId, startBoardConfig, publicRoom, List.of());
    }

    public static RoomResponse mapToRoomResponse(GameRoom room, String securePlayerId, List<Tile> startBoardConfig, boolean publicRoom,
                                         List<ReservedRobotName> reservedRobotNames) {
        return new RoomResponse(
                room.gameId(),
                room.roomCode(),
                securePlayerId,
                room.hostPlayerId(),
                room.status().name(),
                room.players(),
                room.mapId(),
                startBoardConfig,
                publicRoom,
                room.maxPlayers(),
                reservedRobotNames,
                room.wormInStartingDecks(),
                room.trojanHorseInStartingDecks(),
                null,
                null,
                null);
    }

    public static RoomResponse mapToActiveRoomResponse(GameRoom room, String securePlayerId, List<Tile> startBoardConfig, boolean publicRoom,
                                         List<ReservedRobotName> reservedRobotNames, boolean paused, Long pauseEndsAtEpochMs) {
        return new RoomResponse(
                room.gameId(),
                room.roomCode(),
                securePlayerId,
                room.hostPlayerId(),
                room.status().name(),
                room.players(),
                room.mapId(),
                startBoardConfig,
                publicRoom,
                room.maxPlayers(),
                reservedRobotNames,
                room.wormInStartingDecks(),
                room.trojanHorseInStartingDecks(),
                room.training(),
                paused,
                pauseEndsAtEpochMs);
    }
}
