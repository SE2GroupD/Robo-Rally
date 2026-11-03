package com.groupd.roborally.room.api;

public record CreateRoomRequest(String playerName, Boolean training, Integer maxPlayers) {
}
