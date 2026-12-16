package com.groupd.roborally.room.repository;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomStatus;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Repository
public class InMemoryRoomRepository implements RoomRepository {
    private final ConcurrentHashMap<String, GameRoom> roomsByCode = new ConcurrentHashMap<>();
    public GameRoom findByCode(String code) { return roomsByCode.get(code); }
    public GameRoom findById(UUID gameId) {
        return roomsByCode.values().stream().filter(room -> room.gameId().equals(gameId)).findFirst().orElse(null);
    }
    public void save(GameRoom room) { roomsByCode.put(room.roomCode(), room); }
    public void remove(String code) { roomsByCode.remove(code); }
    public boolean isMapInUse(String mapId) {
        return roomsByCode.values().stream().anyMatch(room -> mapId.equals(room.mapId()));
    }
    @Override
    public GameRoom findActiveByPlayerId(String playerId) {
        List<GameRoom> active = findAllActiveByPlayerId(playerId);
        return active.isEmpty() ? null : active.getFirst();
    }
    @Override
    public List<GameRoom> findAllActiveByPlayerId(String playerId) {
        if (playerId == null || playerId.isBlank()) {
            return List.of();
        }
        return roomsByCode.values().stream()
                .filter(room -> room.status() == RoomStatus.STARTED)
                .filter(room -> room.players().stream().anyMatch(player -> player.playerId().equals(playerId)))
                .toList();
    }
}
