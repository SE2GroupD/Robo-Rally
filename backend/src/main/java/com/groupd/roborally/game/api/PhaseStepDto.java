package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.ActivationStep;

import java.util.List;

/** Every robot's state right after one phase of a register. `card` is only set in the CARD phase. */
public record PhaseStepDto(ActivationStep phase, List<RobotStepDto> robots) {
}
