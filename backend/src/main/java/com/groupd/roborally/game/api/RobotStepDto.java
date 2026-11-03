package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.CardType;
import com.groupd.roborally.game.domain.Direction;

/** One robot's card in one register, and where it ended up afterwards. */
public record RobotStepDto(String playerId, CardType card, int x, int y, Direction direction) {
}
