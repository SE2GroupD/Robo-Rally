package com.example.demo.dto;

public record CreateRoomRequest(String playerName, Boolean training, Integer maxPlayers) {
}
