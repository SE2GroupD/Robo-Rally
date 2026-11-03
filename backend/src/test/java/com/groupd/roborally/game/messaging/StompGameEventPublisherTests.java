package com.groupd.roborally.game.messaging;

import com.groupd.roborally.game.dto.response.PlayerReadyEventResponse;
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
        verify(template).convertAndSend("/topic/game/game/ready-status", new PlayerReadyEventResponse("player", ready));
        verifyNoMoreInteractions(template);
    }
}
