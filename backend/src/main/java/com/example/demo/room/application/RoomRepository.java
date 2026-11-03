package com.example.demo.room.application;
import com.example.demo.room.domain.GameRoom;
import java.util.UUID;

/** Active lobby storage; authorization and lifecycle belong to the application. */
public interface RoomRepository {
    GameRoom findByCode(String code);
    GameRoom findById(UUID gameId);
    void save(GameRoom room);
    void remove(String code);
}
