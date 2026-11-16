package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.ActivationStep;

import java.util.List;

/**
 * Every robot's state right after one phase of a register. `card` is only set in the CARD phase;
 * `checkpointEvents` lists claimed checkpoints and `beams` lists the board lasers that fired.
 */
public record PhaseStepResponse(ActivationStep phase, List<RobotStepResponse> robots,
                                List<CheckpointEventResponse> checkpointEvents, List<LaserBeamResponse> beams) {
    public PhaseStepResponse(ActivationStep phase, List<RobotStepResponse> robots) {
        this(phase, robots, List.of(), List.of());
    }
}
