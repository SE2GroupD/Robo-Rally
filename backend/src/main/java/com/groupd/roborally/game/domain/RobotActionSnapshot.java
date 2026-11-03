package com.groupd.roborally.game.domain;

/** One robot's card in one register, and where it ended up afterwards. */
public record RobotActionSnapshot(String playerId, CardType card, int x, int y, Direction direction) {
}
