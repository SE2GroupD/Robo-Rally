package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.Direction;

public record RobotStateDto(String playerId, int x, int y, Direction direction) {
}
