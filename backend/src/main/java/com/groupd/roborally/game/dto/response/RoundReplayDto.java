package com.groupd.roborally.game.dto.response;

import java.util.List;

/** Replay of one round: where robots started, then each register's result. */
public record RoundReplayDto(int round, List<RobotStateDto> startingRobots, List<RegisterStepDto> steps) {
}
