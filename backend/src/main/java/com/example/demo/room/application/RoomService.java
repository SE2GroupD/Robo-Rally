package com.example.demo.room.application;

import com.example.demo.game.domain.GameBoard;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.room.domain.KickReason;
import com.example.demo.game.domain.Position;
import com.example.demo.room.domain.ReservedRobotName;
import com.example.demo.game.domain.Tile;

import java.util.List;
import java.util.UUID;

/** Contract shared by private rooms, public rooms and gameplay. */
public interface RoomService {
    GameBoard boardFor(GameRoom room);

    List<Tile> startTiles(GameRoom room);

    GameRoom createRoom(String playerName, String playerId);

    GameRoom createRoom(String playerName, String playerId, boolean training);

    GameRoom createRoom(String playerName, String playerId, boolean training, int maxPlayers);

    GameRoom joinRoom(String roomCode, String playerName, String playerId);

    GameRoom getRoom(UUID gameId, String playerId);

    GameRoom startRoom(UUID gameId, String playerId);

    void leaveRoom(UUID gameId, String playerId);

    GameRoom kickPlayer(UUID gameId, String hostId, String playerId, KickReason reason);

    GameRoom selectRobot(UUID gameId, String playerId, int avatarId);

    GameRoom selectStart(UUID gameId, String playerId, Position position, String mapId);

    GameRoom selectMap(UUID gameId, String playerId, String mapId);

    GameRoom setRobotName(UUID gameId, String playerId, String robotName);

    String suggestRobotName(UUID gameId, String playerId);

    List<ReservedRobotName> reservedRobotNames(GameRoom room);

    GameRoom setMaxPlayers(UUID gameId, String playerId, int maxPlayers);

    GameRoom getRoomByGameId(UUID gameId);
}
