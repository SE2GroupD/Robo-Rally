package com.example.demo.room.api;

import com.example.demo.room.domain.GameRoom;
import com.example.demo.room.domain.ReservedRobotName;
import com.example.demo.room.domain.RoomPlayer;
import com.example.demo.game.domain.Tile;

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
        List<ReservedRobotName> reservedRobotNames) {

    public static RoomResponse forPlayer(GameRoom room, String securePlayerId) {
        return forPlayer(room, securePlayerId, List.of());
    }

    public static RoomResponse forPlayer(GameRoom room, String securePlayerId, List<Tile> startBoardConfig) {
        return forPlayer(room, securePlayerId, startBoardConfig, false);
    }

    public static RoomResponse forPlayer(GameRoom room, String securePlayerId, List<Tile> startBoardConfig, boolean publicRoom) {
        return forPlayer(room, securePlayerId, startBoardConfig, publicRoom, List.of());
    }

    public static RoomResponse forPlayer(GameRoom room, String securePlayerId, List<Tile> startBoardConfig, boolean publicRoom,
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
                reservedRobotNames);
    }
}
