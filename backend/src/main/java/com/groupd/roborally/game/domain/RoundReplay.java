package com.groupd.roborally.game.domain;

import java.util.List;

/** Replay of one round: where robots started, then each register's result. */
public record RoundReplay(int round, List<RobotSnapshot> startingRobots, List<RegisterReplay> steps) {
    public RoundReplay {
        startingRobots = List.copyOf(startingRobots);
        steps = List.copyOf(steps);
    }
}
