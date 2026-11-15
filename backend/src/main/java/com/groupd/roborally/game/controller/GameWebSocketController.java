package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.request.PlayerReadyRequest;
import com.groupd.roborally.game.service.PlayerPresenceService;
import com.groupd.roborally.game.service.GameService;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.security.Principal;
import java.util.UUID;

@Controller
public class GameWebSocketController {

    private static final Logger log = LoggerFactory.getLogger(GameWebSocketController.class);
    private final GameService gameService;
    private final PlayerPresenceService presenceService;

    public GameWebSocketController(GameService gameService, PlayerPresenceService presenceService) {
        this.gameService = gameService;
        this.presenceService = presenceService;
    }

    @MessageMapping("/game/{roomId}/player-ready")
    public void handlePlayerReady(
            @DestinationVariable String roomId,
            @Payload PlayerReadyRequest request,
            Principal principal) {

        // Get the real ID from the token, ignoring the client's payload
        // request.playerId()
        String authenticatedPlayerId = principal.getName();

        // Update the backend game state using the secured ID
        if (request.expectedRound() == null) {
            gameService.markPlayerReady(roomId, authenticatedPlayerId, request.isReady());
        } else {
            gameService.markPlayerReady(roomId, authenticatedPlayerId, request.isReady(), request.expectedRound());
        }

    }

    @MessageMapping("/game/{roomId}/heartbeat")
    public void handleHeartbeat(@DestinationVariable UUID roomId, Principal principal) {
        if (principal != null) {
            presenceService.recordActivity(roomId, principal.getName());
        }
    }

    @MessageExceptionHandler(IllegalStateException.class)
    public void handleStaleGameMessage(IllegalStateException ex) {
        log.debug("Ignoring stale WebSocket game message: {}", ex.getMessage());
    }
}
