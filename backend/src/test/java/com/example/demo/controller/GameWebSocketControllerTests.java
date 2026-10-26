package com.example.demo.controller;

import com.example.demo.dto.PlayerReadyEvent;
import com.example.demo.dto.PlayerReadyRequest;
import com.example.demo.service.GameService;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.security.Principal;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class GameWebSocketControllerTests {

    private final SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
    private final GameService gameService = mock(GameService.class);
    private final GameWebSocketController controller = new GameWebSocketController(messagingTemplate, gameService);
    private final Principal principal = () -> "player-1";

    @Test
    void readyStatusUsesTheAuthenticatedPlayerNotThePayloadId() {
        controller.handlePlayerReady("game-1", new PlayerReadyRequest("someone-else", true), principal);

        verify(gameService).markPlayerReady("game-1", "player-1", true);
        verify(messagingTemplate).convertAndSend("/topic/game/game-1/ready-status", new PlayerReadyEvent("player-1", true));
    }

    @Test
    void notReadyIsBroadcastToo() {
        controller.handlePlayerReady("game-1", new PlayerReadyRequest(null, false), principal);

        verify(gameService).markPlayerReady("game-1", "player-1", false);
        verify(messagingTemplate).convertAndSend("/topic/game/game-1/ready-status", new PlayerReadyEvent("player-1", false));
    }

    @Test
    void nothingIsBroadcastWhenTheGameRejectsTheUpdate() {
        doThrow(new IllegalStateException("no session")).when(gameService).markPlayerReady("game-1", "player-1", true);

        assertThrows(IllegalStateException.class,
                () -> controller.handlePlayerReady("game-1", new PlayerReadyRequest(null, true), principal));
        verifyNoInteractions(messagingTemplate);
    }
}
