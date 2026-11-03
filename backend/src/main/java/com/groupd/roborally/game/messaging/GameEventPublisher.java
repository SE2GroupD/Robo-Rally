package com.groupd.roborally.game.messaging;

import com.groupd.roborally.game.dto.response.GameStateResultResponse;
/** Outbound application port; implementations own transport and serialization. */
public interface GameEventPublisher {
    void publishGameState(GameStateResultResponse state);

    void publishPlayerReady(String roomId, String playerId, boolean isReady);
}
