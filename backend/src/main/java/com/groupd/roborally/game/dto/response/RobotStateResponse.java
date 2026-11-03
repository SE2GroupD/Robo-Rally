package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.Direction;

public record RobotStateResponse(String playerId, int x, int y, Direction direction) {
}
