package com.groupd.roborally.game.domain;

import java.util.List;

/** Every robot's state right after one phase of a register. `card` is only set in the CARD phase. */
public record PhaseReplay(ActivationStep phase, List<RobotActionSnapshot> robots) {
    public PhaseReplay {
        robots = List.copyOf(robots);
    }
}
