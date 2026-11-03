package com.example.demo.support;
import com.example.demo.maps.application.MapLayoutService;
import com.example.demo.room.application.GameRoomManager;
import com.example.demo.room.application.RoomEventPublisher;
import com.example.demo.room.infrastructure.InMemoryRoomRepository;
import com.example.demo.room.infrastructure.StompRoomEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import static org.mockito.Mockito.mock;

public final class TestBackend {
    private TestBackend() {}
    public static GameRoomManager rooms() { return rooms(new MapLayoutService()); }
    public static GameRoomManager rooms(MapLayoutService maps) {
        return new GameRoomManager(maps, new InMemoryRoomRepository(), mock(RoomEventPublisher.class));
    }
    public static GameRoomManager rooms(MapLayoutService maps, SimpMessagingTemplate messaging) {
        return new GameRoomManager(maps, new InMemoryRoomRepository(), new StompRoomEventPublisher(messaging));
    }
}
