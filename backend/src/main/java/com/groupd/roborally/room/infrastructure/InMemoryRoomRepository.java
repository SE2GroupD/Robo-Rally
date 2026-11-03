package com.groupd.roborally.room.infrastructure;
import com.groupd.roborally.room.application.RoomRepository;
import com.groupd.roborally.room.domain.GameRoom;
import org.springframework.stereotype.Repository;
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
}
