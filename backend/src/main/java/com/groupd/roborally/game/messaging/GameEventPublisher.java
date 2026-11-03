package com.groupd.roborally.game.messaging;

/** Outbound application port; implementations own transport and serialization. */
public interface GameEventPublisher {
    void publishPlayerReady(String roomId, String playerId, boolean isReady);
}
