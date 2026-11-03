package com.example.demo.room.infrastructure;
import com.example.demo.room.application.RoomEventPublisher;
import com.example.demo.room.api.PlayerKickedEvent;
import com.example.demo.room.domain.KickReason;
import com.example.demo.room.domain.ReservedRobotName;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import java.util.List;
import java.util.UUID;

@Component
public class StompRoomEventPublisher implements RoomEventPublisher {
    private final SimpMessagingTemplate messaging;
    public StompRoomEventPublisher(SimpMessagingTemplate messaging) { this.messaging = messaging; }
    public void playerKicked(UUID gameId, String playerId, KickReason reason) {
        messaging.convertAndSend("/topic/room/" + gameId + "/kicked", new PlayerKickedEvent(playerId, reason));
    }
    public void robotNamesChanged(UUID gameId, List<ReservedRobotName> names) {
        messaging.convertAndSend("/topic/room/" + gameId + "/robot-names", List.copyOf(names));
    }
}
