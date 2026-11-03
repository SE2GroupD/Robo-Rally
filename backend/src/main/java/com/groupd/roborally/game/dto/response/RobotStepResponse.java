package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;

/** One robot's card in one register, and where it ended up afterwards. */
public record RobotStepResponse(String playerId, CardType card, int x, int y, Direction direction) {
}
