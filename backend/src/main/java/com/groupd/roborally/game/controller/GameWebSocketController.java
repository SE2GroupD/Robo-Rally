package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.request.PlayerReadyRequest;
import com.groupd.roborally.game.service.GameService;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Controller
public class GameWebSocketController {

    private final GameService gameService;

    public GameWebSocketController(GameService gameService) {
        this.gameService = gameService;
    }

    @MessageMapping("/game/{roomId}/player-ready")
    public void handlePlayerReady(
            @DestinationVariable String roomId,
            @Payload PlayerReadyRequest request,
            Principal principal) {

        // Get the real ID from the token, ignoring the client's payload request.playerId()
        String authenticatedPlayerId = principal.getName();

        // Update the backend game state using the secured ID
        if (request.expectedRound() == null) {
            gameService.markPlayerReady(roomId, authenticatedPlayerId, request.isReady());
        } else {
            gameService.markPlayerReady(roomId, authenticatedPlayerId, request.isReady(), request.expectedRound());
        }

    }
}
