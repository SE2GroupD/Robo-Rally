package com.groupd.roborally.room.domain;

import java.util.List;
import java.util.UUID;

public record GameRoom(UUID gameId, String roomCode, String hostPlayerId, List<RoomPlayer> players, RoomStatus status, boolean training, String mapId, int maxPlayers) {
    public static final int MIN_PLAYERS = 2;
    public static final int MAX_PLAYERS = 6;

    public GameRoom(UUID gameId, String roomCode, String hostPlayerId, List<RoomPlayer> players, RoomStatus status, boolean training, String mapId) {
        this(gameId, roomCode, hostPlayerId, players, status, training, mapId, MAX_PLAYERS);
    }

    public GameRoom(UUID gameId, String roomCode, String hostPlayerId, List<RoomPlayer> players, RoomStatus status, boolean training) {
        this(gameId, roomCode, hostPlayerId, players, status, training, null);
    }

    public GameRoom(UUID gameId, String roomCode, String hostPlayerId, List<RoomPlayer> players, RoomStatus status) {
        this(gameId, roomCode, hostPlayerId, players, status, false);
    }

    public GameRoom {
        players = List.copyOf(players);
    }
}
