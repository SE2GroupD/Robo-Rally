package com.groupd.roborally.game.model;

import java.util.List;

/** Events captured immediately after one phase of a register. */
public record PhaseReplay(ActivationStep phase, List<RobotActionSnapshot> robots,
                          List<CheckpointEvent> checkpointEvents, List<LaserBeam> beams) {

    public PhaseReplay(ActivationStep phase, List<RobotActionSnapshot> robots) {
        this(phase, robots, List.of(), List.of());
    }

    public PhaseReplay {
        robots = List.copyOf(robots);
        checkpointEvents = List.copyOf(checkpointEvents);
        beams = List.copyOf(beams);
    }
}
