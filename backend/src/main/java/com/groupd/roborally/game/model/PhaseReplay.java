package com.groupd.roborally.game.model;

import java.util.List;

/** Every robot's state right after one phase of a register. `card` is only set in the CARD phase. */
public record PhaseReplay(ActivationStep phase, List<RobotActionSnapshot> robots, List<CheckpointEvent> checkpointEvents) {
    public PhaseReplay {
        robots = List.copyOf(robots);
        checkpointEvents = List.copyOf(checkpointEvents);
    }

    public PhaseReplay(ActivationStep phase, List<RobotActionSnapshot> robots) {
        this(phase, robots, List.of());
    }
}
