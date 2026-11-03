package com.example.demo.game.infrastructure;

import com.example.demo.game.api.PlayerReadyEvent;
import com.example.demo.game.application.GameEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
public class StompGameEventPublisher implements GameEventPublisher {
    private final SimpMessagingTemplate messagingTemplate;

    public StompGameEventPublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void publishPlayerReady(String gameId, String playerId, boolean isReady) {
        messagingTemplate.convertAndSend("/topic/game/" + gameId + "/ready-status",
                new PlayerReadyEvent(playerId, isReady));
    }
}
