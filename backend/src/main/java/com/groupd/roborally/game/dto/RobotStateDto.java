package com.groupd.roborally.game.dto;

import com.groupd.roborally.game.model.Direction;

public record RobotStateDto(String playerId, int x, int y, Direction direction) {
}
