package com.example.demo.game.infrastructure;

import com.example.demo.game.api.PlayerReadyEvent;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import static org.mockito.Mockito.*;

class StompGameEventPublisherTests {
    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void preservesDestinationAndPayload(boolean ready) {
        var template = mock(SimpMessagingTemplate.class);
        new StompGameEventPublisher(template).publishPlayerReady("game", "player", ready);
        verify(template).convertAndSend("/topic/game/game/ready-status", new PlayerReadyEvent("player", ready));
        verifyNoMoreInteractions(template);
    }
}
