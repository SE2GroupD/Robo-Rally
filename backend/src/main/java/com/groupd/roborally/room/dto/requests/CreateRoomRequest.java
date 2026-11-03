package com.groupd.roborally.room.dto.requests;

public record CreateRoomRequest(String playerName, Boolean training, Integer maxPlayers) {
}
