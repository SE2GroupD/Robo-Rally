package com.example.demo.game.api;

import com.example.demo.game.domain.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import java.util.ArrayList;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class ReplayMapperTests {
    @Test
    void preservesNestedReplayJsonIncludingNullCardsAndEmptySteps() {
        var mapper = JsonMapper.builder().build();
        var robot = new RobotSnapshot("p", 1, 2, Direction.EAST);
        var action = new RobotActionSnapshot("p", null, 3, 2, Direction.SOUTH);
        var phases = new ArrayList<>(List.of(new PhaseReplay(ResolutionPhase.GEAR, List.of(action))));
        var replay = new RoundReplay(2, List.of(robot), List.of(new RegisterReplay(3, phases)));
        phases.clear();
        var expected = new TurnResolutionDto(2, List.of(new RobotStateDto("p", 1, 2, Direction.EAST)),
                List.of(new RegisterStepDto(3, List.of(new PhaseStepDto(ResolutionPhase.GEAR,
                        List.of(new RobotStepDto("p", null, 3, 2, Direction.SOUTH)))))));
        assertEquals(mapper.readTree(mapper.writeValueAsString(expected)),
                mapper.readTree(mapper.writeValueAsString(ReplayMapper.toDto(replay))));
        assertEquals(List.of(), ReplayMapper.toDto(new RoundReplay(1, List.of(robot), List.of())).steps());
        assertNull(ReplayMapper.toDto(null));
    }
}
