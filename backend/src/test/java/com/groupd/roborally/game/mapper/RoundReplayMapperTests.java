package com.groupd.roborally.game.mapper;

import com.groupd.roborally.game.dto.response.PhaseStepDto;
import com.groupd.roborally.game.dto.response.RobotStateDto;
import com.groupd.roborally.game.dto.response.RegisterStepDto;
import com.groupd.roborally.game.dto.response.RobotStepDto;
import com.groupd.roborally.game.dto.response.RoundReplayDto;
import com.groupd.roborally.game.model.RobotSnapshot;
import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.RobotActionSnapshot;
import com.groupd.roborally.game.model.RegisterReplay;
import com.groupd.roborally.game.model.PhaseReplay;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.RoundReplay;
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
