package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import java.util.ArrayList;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class RoundReplayMapperTests {
    @Test
    void preservesNestedReplayJsonIncludingNullCardsAndEmptySteps() {
        var mapper = JsonMapper.builder().build();
        var robot = new RobotSnapshot("p", 1, 2, Direction.EAST);
        var action = new RobotActionSnapshot("p", null, 3, 2, Direction.SOUTH);
        var phases = new ArrayList<>(List.of(new PhaseReplay(ActivationStep.GEAR, List.of(action))));
        var replay = new RoundReplay(2, List.of(robot), List.of(new RegisterReplay(3, phases)));
        phases.clear();
        var expected = new RoundReplayDto(2, List.of(new RobotStateDto("p", 1, 2, Direction.EAST)),
                List.of(new RegisterStepDto(3, List.of(new PhaseStepDto(ActivationStep.GEAR,
                        List.of(new RobotStepDto("p", null, 3, 2, Direction.SOUTH)))))));
        assertEquals(mapper.readTree(mapper.writeValueAsString(expected)),
                mapper.readTree(mapper.writeValueAsString(RoundReplayMapper.mapToRoundReplayDto(replay))));
        assertEquals(List.of(), RoundReplayMapper.mapToRoundReplayDto(new RoundReplay(1, List.of(robot), List.of())).steps());
        assertNull(RoundReplayMapper.mapToRoundReplayDto(null));
    }
}
