package com.groupd.roborally.room.messaging;
import com.groupd.roborally.room.dto.response.PlayerKickedEventResponse;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.room.model.ReservedRobotName;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import java.util.List;
import java.util.UUID;

@Component
public class StompRoomEventPublisher implements RoomEventPublisher {
    private final SimpMessagingTemplate messagingTemplate;
    public StompRoomEventPublisher(SimpMessagingTemplate messagingTemplate) { this.messagingTemplate = messagingTemplate; }
    public void publishPlayerKicked(UUID roomId, String playerId, KickReason reason) {
        messagingTemplate.convertAndSend("/topic/game/" + roomId + "/kicked", new PlayerKickedEventResponse(playerId, reason));
    }
    public void publishRobotNamesChanged(UUID roomId, List<ReservedRobotName> names) {
        messagingTemplate.convertAndSend("/topic/game/" + roomId + "/robot-names", List.copyOf(names));
    }
}
