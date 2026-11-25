package com.groupd.roborally.game.model;

import java.util.List;
import java.util.Map;

/** Replay of one round: where robots started, then each register's result. */
public record RoundReplay(int round, List<RobotSnapshot> startingRobots, List<RegisterReplay> steps,
        List<Map<String, CardType>> revealedRegisters) {
    public RoundReplay {
        startingRobots = List.copyOf(startingRobots);
        steps = List.copyOf(steps);
        revealedRegisters = List.copyOf(revealedRegisters);
    }
}
