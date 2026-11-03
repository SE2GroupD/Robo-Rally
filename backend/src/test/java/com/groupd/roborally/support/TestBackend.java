package com.groupd.roborally.support;
import com.groupd.roborally.maps.application.MapLayoutService;
import com.groupd.roborally.room.application.DefaultRoomService;
import com.groupd.roborally.room.application.RoomEventPublisher;
import com.groupd.roborally.room.infrastructure.InMemoryRoomRepository;
import com.groupd.roborally.room.infrastructure.StompRoomEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import static org.mockito.Mockito.mock;

public final class TestBackend {
    private TestBackend() {}
    public static DefaultRoomService createRoomService() { return createRoomService(new MapLayoutService()); }
    public static DefaultRoomService createRoomService(MapLayoutService maps) {
        return new DefaultRoomService(maps, new InMemoryRoomRepository(), mock(RoomEventPublisher.class));
    }
    public static DefaultRoomService createRoomService(MapLayoutService maps, SimpMessagingTemplate messaging) {
        return new DefaultRoomService(maps, new InMemoryRoomRepository(), new StompRoomEventPublisher(messaging));
    }
}
