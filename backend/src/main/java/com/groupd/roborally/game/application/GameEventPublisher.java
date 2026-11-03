package com.groupd.roborally.game.application;

/** Outbound application port; implementations own transport and serialization. */
public interface GameEventPublisher {
    void publishPlayerReady(String roomId, String playerId, boolean isReady);
}
