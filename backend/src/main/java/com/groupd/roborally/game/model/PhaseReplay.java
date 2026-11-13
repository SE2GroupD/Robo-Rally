package com.groupd.roborally.game.model;

import java.util.List;

/** Every robot's state right after one phase of a register. `card` is only set in the CARD phase; `beams` are the board lasers that fired in the BOARD_LASER phase. */
public record PhaseReplay(ActivationStep phase, List<RobotActionSnapshot> robots, List<LaserBeam> beams) {

    public PhaseReplay(ActivationStep phase, List<RobotActionSnapshot> robots) {
        this(phase, robots, List.of());
    }

    public PhaseReplay {
        robots = List.copyOf(robots);
        beams = List.copyOf(beams);
    }
}
