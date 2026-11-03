package com.groupd.roborally.game.messaging;

import com.groupd.roborally.game.dto.response.PlayerReadyEventResponse;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
public class StompGameEventPublisher implements GameEventPublisher {
    private final SimpMessagingTemplate messagingTemplate;

    public StompGameEventPublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void publishPlayerReady(String roomId, String playerId, boolean isReady) {
        messagingTemplate.convertAndSend("/topic/game/" + roomId + "/ready-status",
                new PlayerReadyEventResponse(playerId, isReady));
    }
}
