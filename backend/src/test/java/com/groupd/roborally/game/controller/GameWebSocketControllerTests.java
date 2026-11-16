package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.request.PlayerReadyRequest;
import com.groupd.roborally.game.service.GameService;
import com.groupd.roborally.game.service.PlayerPresenceService;

import org.junit.jupiter.api.Test;

import java.security.Principal;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class GameWebSocketControllerTests {

    private final GameService gameService = mock(GameService.class);
    private final PlayerPresenceService presenceService = mock(PlayerPresenceService.class);
    private final GameWebSocketController controller = new GameWebSocketController(gameService, presenceService);
    private final Principal principal = () -> "player-1";

    @Test
    void readyStatusDelegatesUsingAuthenticatedPlayerNotPayloadId() {
        controller.handlePlayerReady("game-1", new PlayerReadyRequest("someone-else", true), principal);

        verify(gameService).markPlayerReady("game-1", "player-1", true);
    }

    @Test
    void verifyNotReadyIsDelegatedToo() {
        controller.handlePlayerReady("game-1", new PlayerReadyRequest(null, false), principal);

        verify(gameService).markPlayerReady("game-1", "player-1", false);
    }

    @Test
    void verifyServiceRejectionPropagates() {
        doThrow(new IllegalStateException("no session")).when(gameService).markPlayerReady("game-1", "player-1", true);

        assertThrows(IllegalStateException.class,
                () -> controller.handlePlayerReady("game-1", new PlayerReadyRequest(null, true), principal));
    }

    @Test
    void passesExpectedRoundAlongWithAuthenticatedIdentity() {
        controller.handlePlayerReady("game-1", new PlayerReadyRequest("spoofed", true, 4), principal);
        verify(gameService).markPlayerReady("game-1", "player-1", true, 4);
    }

    @Test
    void heartbeatRecordsPresenceActivityWhenAuthenticatedAndIgnoresNullPrincipal() {
        java.util.UUID roomId = java.util.UUID.randomUUID();
        controller.handleHeartbeat(roomId, principal);
        verify(presenceService).recordActivity(roomId, "player-1");

        controller.handleHeartbeat(roomId, null);
        org.mockito.Mockito.verifyNoMoreInteractions(presenceService);
    }

    @Test
    void staleGameMessageExceptionHandlerDoesNotThrow() {
        org.junit.jupiter.api.Assertions.assertDoesNotThrow(
                () -> controller.handleStaleGameMessage(new IllegalStateException("stale round")));
    }

}
