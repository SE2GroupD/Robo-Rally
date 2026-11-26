package com.groupd.roborally.game.mapper;

import com.groupd.roborally.game.dto.response.PhaseStepResponse;
import com.groupd.roborally.game.dto.response.RobotStateResponse;
import com.groupd.roborally.game.dto.response.RegisterStepResponse;
import com.groupd.roborally.game.dto.response.RobotStepResponse;
import com.groupd.roborally.game.dto.response.RoundReplayResponse;
import com.groupd.roborally.game.dto.response.CheckpointEventResponse;
import com.groupd.roborally.game.dto.response.LaserBeamResponse;
import com.groupd.roborally.game.model.RobotSnapshot;
import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.RobotActionSnapshot;
import com.groupd.roborally.game.model.RegisterReplay;
import com.groupd.roborally.game.model.PhaseReplay;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.RoundReplay;
import com.groupd.roborally.game.model.CheckpointEvent;
import com.groupd.roborally.game.model.LaserBeam;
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
        var phases = new ArrayList<>(List.of(new PhaseReplay(ActivationStep.GEAR, List.of(action),
                List.of(new CheckpointEvent("p", 2)), List.of(new LaserBeam(0, 2, Direction.EAST, 3, 2, 1, "p")))));
        var reveals = List.of(java.util.Map.of("p", com.groupd.roborally.game.model.CardType.MOVE_1));
        var replay = new RoundReplay(2, List.of(robot), List.of(new RegisterReplay(3, phases)), reveals);
        phases.clear();
        var expected = new RoundReplayResponse(2, List.of(new RobotStateResponse("p", 1, 2, Direction.EAST)),
                List.of(new RegisterStepResponse(3, List.of(new PhaseStepResponse(ActivationStep.GEAR,
                        List.of(new RobotStepResponse("p", null, 3, 2, Direction.SOUTH)),
                        List.of(new CheckpointEventResponse("p", 2)),
                        List.of(new LaserBeamResponse(0, 2, Direction.EAST, 3, 2, 1, "p")))))), reveals);
        assertEquals(mapper.readTree(mapper.writeValueAsString(expected)),
                mapper.readTree(mapper.writeValueAsString(RoundReplayMapper.mapToRoundReplayResponse(replay))));
        assertEquals(List.of(), RoundReplayMapper.mapToRoundReplayResponse(new RoundReplay(1, List.of(robot), List.of(), List.of())).steps());
        assertNull(RoundReplayMapper.mapToRoundReplayResponse(null));
    }
}
