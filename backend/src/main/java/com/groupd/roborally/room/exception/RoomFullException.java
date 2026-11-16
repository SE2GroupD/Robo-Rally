package com.groupd.roborally.room.exception;

/** Thrown when a player tries to join a room that already has the host's chosen number of players. */
public class RoomFullException extends RuntimeException {
    private final int playerCount;
    private final int maxPlayers;

    public RoomFullException(int playerCount, int maxPlayers) {
        super("This room is full (" + playerCount + " / " + maxPlayers + ").");
        this.playerCount = playerCount;
        this.maxPlayers = maxPlayers;
    }

    public int getPlayerCount() {
        return playerCount;
    }

    public int getMaxPlayers() {
        return maxPlayers;
    }
}
