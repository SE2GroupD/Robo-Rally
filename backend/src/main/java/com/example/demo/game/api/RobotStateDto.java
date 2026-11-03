package com.example.demo.game.api;

import com.example.demo.game.domain.Direction;

public record RobotStateDto(String playerId, int x, int y, Direction direction) {
}
