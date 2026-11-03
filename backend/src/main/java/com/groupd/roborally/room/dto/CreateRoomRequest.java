package com.groupd.roborally.room.dto;

public record CreateRoomRequest(String playerName, Boolean training, Integer maxPlayers) {
}
