package com.example.demo.game.application;

/** Outbound application port; implementations own transport and serialization. */
public interface GameEventPublisher {
    void publishPlayerReady(String gameId, String playerId, boolean isReady);
}
