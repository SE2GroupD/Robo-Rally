package com.groupd.roborally.room.messaging;
import com.groupd.roborally.room.dto.response.PlayerKickedEventResponse;
import com.groupd.roborally.room.dto.response.PublicRoomsChangedEventResponse;
import com.groupd.roborally.room.dto.response.RoomUpdatedEventResponse;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.room.model.ReservedRobotName;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import com.groupd.roborally.security.messaging.StompRoomAccessRegistry;
import java.util.List;
import java.util.UUID;

@Component
public class StompRoomEventPublisher implements RoomEventPublisher {
    private final SimpMessagingTemplate messagingTemplate;
    public StompRoomEventPublisher(SimpMessagingTemplate messagingTemplate) { this.messagingTemplate = messagingTemplate; }
    public void publishPlayerKicked(UUID roomId, String playerId, KickReason reason) {
        var headers = SimpMessageHeaderAccessor.create();
        headers.setHeader(StompRoomAccessRegistry.KICKED_PLAYER_HEADER, playerId);
        messagingTemplate.convertAndSend("/topic/game/" + roomId + "/kicked",
                new PlayerKickedEventResponse(playerId, reason), headers.getMessageHeaders());
    }
    public void publishRobotNamesChanged(UUID roomId, List<ReservedRobotName> names) {
        messagingTemplate.convertAndSend("/topic/game/" + roomId + "/robot-names", List.copyOf(names));
    }
    public void publishPublicRoomsChanged() {
        messagingTemplate.convertAndSend(StompRoomAccessRegistry.PUBLIC_ROOMS_TOPIC, new PublicRoomsChangedEventResponse());
    }
    public void publishRoomUpdated(UUID roomId) {
        messagingTemplate.convertAndSend("/topic/game/" + roomId + "/room-updated", new RoomUpdatedEventResponse(roomId));
    }
}
