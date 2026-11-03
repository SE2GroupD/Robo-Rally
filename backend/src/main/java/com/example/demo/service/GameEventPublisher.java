package com.example.demo.service;

/** Outbound application port; implementations own transport and serialization. */
public interface GameEventPublisher {
    void publishPlayerReady(String gameId, String playerId, boolean isReady);
}
