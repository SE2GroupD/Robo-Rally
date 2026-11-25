package com.groupd.roborally.room.service;

import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.ReservedRobotName;
import com.groupd.roborally.game.model.Tile;

import java.util.List;
import java.util.UUID;

/** Contract shared by private rooms, public rooms and gameplay. */
public interface RoomService {
    GameMap createGameMap(GameRoom room);

    List<Tile> getStartTiles(GameRoom room);

    int getRoomCapacity(GameRoom room);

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

    List<ReservedRobotName> getReservedRobotNames(GameRoom room);

    GameRoom setMaxPlayers(UUID gameId, String playerId, int maxPlayers);

    GameRoom getRoomByGameId(UUID gameId);
}
