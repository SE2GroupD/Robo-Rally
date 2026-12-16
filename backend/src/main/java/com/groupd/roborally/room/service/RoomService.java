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

    /** As above; {@code wormInStartingDecks} puts one Worm card in each player's starting deck. */
    GameRoom createRoom(String playerName, String playerId, boolean training, int maxPlayers, boolean wormInStartingDecks);

    /** As above; {@code trojanHorseInStartingDecks} also puts one Trojan Horse card in each player's starting deck. */
    GameRoom createRoom(String playerName, String playerId, boolean training, int maxPlayers, boolean wormInStartingDecks,
                        boolean trojanHorseInStartingDecks);

    GameRoom joinRoom(String roomCode, String playerName, String playerId);

    GameRoom getRoom(UUID gameId, String playerId);

    default GameRoom startRoom(UUID gameId, String playerId) {
        return startRoom(gameId, playerId, false);
    }

    GameRoom startRoom(UUID gameId, String playerId, boolean autoAssignMissing);

    void leaveRoom(UUID gameId, String playerId);

    GameRoom kickPlayer(UUID gameId, String hostId, String playerId, KickReason reason);

    GameRoom selectRobot(UUID gameId, String playerId, int avatarId);

    GameRoom selectStart(UUID gameId, String playerId, Position position, String mapId);

    GameRoom selectMap(UUID gameId, String playerId, String mapId);

    GameRoom setRobotName(UUID gameId, String playerId, String robotName);

    String suggestRobotName(UUID gameId, String playerId);

    List<ReservedRobotName> getReservedRobotNames(GameRoom room);

    GameRoom setMaxPlayers(UUID gameId, String playerId, int maxPlayers);

    /**
     * Host only, while the room waits: puts a Worm and/or a Trojan Horse in every player's starting deck. A null
     * option keeps its current value.
     */
    GameRoom setDeckOptions(UUID gameId, String playerId, Boolean wormInStartingDecks, Boolean trojanHorseInStartingDecks);

    GameRoom getRoomByGameId(UUID gameId);

    /** Deletes a room directly (e.g., when too few players rejoin a scheduled pause on time). */
    default void deleteRoom(UUID gameId) {}

    /** Removes an absent player from a paused game when the game resumes without them. */
    default void kickAbsentPlayer(UUID gameId, String playerId, KickReason reason) {}

    /** Returns the ongoing STARTED room the player belongs to, or null if none. */
    default GameRoom findActiveRoomForPlayer(String playerId) {
        return null;
    }

    /** Returns all ongoing STARTED rooms the player belongs to. */
    default List<GameRoom> findActiveRoomsForPlayer(String playerId) {
        GameRoom active = findActiveRoomForPlayer(playerId);
        return active == null ? List.of() : List.of(active);
    }
}
