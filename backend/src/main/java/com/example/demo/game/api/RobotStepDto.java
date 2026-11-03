package com.example.demo.game.api;

import com.example.demo.game.domain.CardType;
import com.example.demo.game.domain.Direction;

/** One robot's card in one register, and where it ended up afterwards. */
public record RobotStepDto(String playerId, CardType card, int x, int y, Direction direction) {
}
