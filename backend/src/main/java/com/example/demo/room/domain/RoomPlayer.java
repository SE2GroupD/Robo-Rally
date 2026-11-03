package com.example.demo.room.domain;

import com.example.demo.game.domain.Position;

public record RoomPlayer(String playerId, String playerName, Integer avatarId, Position startPosition, String robotName) {

    public RoomPlayer(String playerId, String playerName, Integer avatarId, Position startPosition) {
        this(playerId, playerName, avatarId, startPosition, null);
    }

    public RoomPlayer(String playerId, String playerName, Integer avatarId) {
        this(playerId, playerName, avatarId, null);
    }
}
