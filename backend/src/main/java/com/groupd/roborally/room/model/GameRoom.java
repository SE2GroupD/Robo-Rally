package com.groupd.roborally.room.model;

import java.util.List;
import java.util.UUID;

/**
 * @param wormInStartingDecks the host chose, when creating the room, to put one Worm card in each player's starting
 *                            deck; fixed for the life of the room
 * @param trojanHorseInStartingDecks the same for one Trojan Horse card
 */
public record GameRoom(UUID gameId, String roomCode, String hostPlayerId, List<RoomPlayer> players, RoomStatus status, boolean training, String mapId, int maxPlayers, boolean wormInStartingDecks, boolean trojanHorseInStartingDecks) {
    public static final int MIN_PLAYERS = 2;
    public static final int MAX_PLAYERS = 6;

    public GameRoom(UUID gameId, String roomCode, String hostPlayerId, List<RoomPlayer> players, RoomStatus status, boolean training, String mapId, int maxPlayers, boolean wormInStartingDecks) {
        this(gameId, roomCode, hostPlayerId, players, status, training, mapId, maxPlayers, wormInStartingDecks, false);
    }

    public GameRoom(UUID gameId, String roomCode, String hostPlayerId, List<RoomPlayer> players, RoomStatus status, boolean training, String mapId, int maxPlayers) {
        this(gameId, roomCode, hostPlayerId, players, status, training, mapId, maxPlayers, false, false);
    }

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
