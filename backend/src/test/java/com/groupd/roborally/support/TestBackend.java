package com.groupd.roborally.support;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.maps.service.MapLayoutService;
import com.groupd.roborally.room.service.DefaultRoomService;
import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import com.groupd.roborally.room.messaging.StompRoomEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import static org.mockito.Mockito.mock;

public final class TestBackend {
    public static final com.groupd.roborally.room.service.RoomCoordinator COORDINATOR = new com.groupd.roborally.room.service.RoomCoordinator();
    private TestBackend() {}
    public static DefaultRoomService createRoomService() { return createRoomService(new DefaultMapLayoutService()); }
    public static DefaultRoomService createRoomService(MapLayoutService maps) {
        return new DefaultRoomService(maps, new InMemoryRoomRepository(), mock(RoomEventPublisher.class), COORDINATOR, mock(com.groupd.roborally.room.messaging.RoomAccessRevoker.class));
    }
    public static DefaultRoomService createRoomService(MapLayoutService maps, SimpMessagingTemplate messaging) {
        return new DefaultRoomService(maps, new InMemoryRoomRepository(), new StompRoomEventPublisher(messaging), COORDINATOR, mock(com.groupd.roborally.room.messaging.RoomAccessRevoker.class));
    }
}
