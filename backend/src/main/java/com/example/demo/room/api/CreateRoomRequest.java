package com.example.demo.room.api;

public record CreateRoomRequest(String playerName, Boolean training, Integer maxPlayers) {
}
