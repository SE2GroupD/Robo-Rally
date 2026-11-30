package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import java.util.List;
import java.util.Map;

/** Replay of one round: where robots started, then each register's result. */
public record RoundReplayResponse(int round, List<RobotStateResponse> startingRobots, List<RegisterStepResponse> steps,
        List<Map<String, CardType>> revealedRegisters) {
}
