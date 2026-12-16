package com.groupd.roborally.room.repository;
import com.groupd.roborally.room.model.GameRoom;
import java.util.List;
import java.util.UUID;

/** Active lobby storage; authorization and lifecycle belong to the application. */
public interface RoomRepository {
    GameRoom findByCode(String code);
    GameRoom findById(UUID gameId);
    void save(GameRoom room);
    void remove(String code);
    boolean isMapInUse(String mapId);
    default GameRoom findActiveByPlayerId(String playerId) {
        return null;
    }
    default List<GameRoom> findAllActiveByPlayerId(String playerId) {
        GameRoom active = findActiveByPlayerId(playerId);
        return active == null ? List.of() : List.of(active);
    }
}
