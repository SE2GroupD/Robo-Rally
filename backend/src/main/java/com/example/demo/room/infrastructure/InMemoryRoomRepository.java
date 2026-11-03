package com.example.demo.room.infrastructure;
import com.example.demo.room.application.RoomRepository;
import com.example.demo.room.domain.GameRoom;
import org.springframework.stereotype.Repository;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Repository
public class InMemoryRoomRepository implements RoomRepository {
    private final ConcurrentHashMap<String, GameRoom> rooms = new ConcurrentHashMap<>();
    public GameRoom findByCode(String code) { return rooms.get(code); }
    public GameRoom findById(UUID gameId) {
        return rooms.values().stream().filter(room -> room.gameId().equals(gameId)).findFirst().orElse(null);
    }
    public void save(GameRoom room) { rooms.put(room.roomCode(), room); }
    public void remove(String code) { rooms.remove(code); }
}
