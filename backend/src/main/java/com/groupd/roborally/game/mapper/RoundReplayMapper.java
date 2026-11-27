package com.groupd.roborally.game.mapper;

import com.groupd.roborally.game.dto.response.LaserBeamResponse;
import com.groupd.roborally.game.dto.response.PhaseStepResponse;
import com.groupd.roborally.game.dto.response.RobotStateResponse;
import com.groupd.roborally.game.dto.response.RegisterStepResponse;
import com.groupd.roborally.game.dto.response.RobotStepResponse;
import com.groupd.roborally.game.dto.response.RoundReplayResponse;
import com.groupd.roborally.game.dto.response.CheckpointEventResponse;
import com.groupd.roborally.game.model.RoundReplay;
import com.groupd.roborally.game.model.RobotSnapshot;

/** Converts immutable domain replay values to the existing public JSON representation. */
public final class RoundReplayMapper {
    private RoundReplayMapper() {}

    public static RobotStateResponse mapToRobotStateResponse(RobotSnapshot robot) {
        return new RobotStateResponse(robot.playerId(), robot.x(), robot.y(), robot.direction());
    }

    public static RoundReplayResponse mapToRoundReplayResponse(RoundReplay replay) {
        if (replay == null) return null;
        return new RoundReplayResponse(replay.round(),
                replay.startingRobots().stream().map(RoundReplayMapper::mapToRobotStateResponse).toList(),
                replay.steps().stream().map(register -> new RegisterStepResponse(register.registerNumber(),
                        register.phases().stream().map(phase -> new PhaseStepResponse(phase.phase(),
                                phase.robots().stream().map(robot -> new RobotStepResponse(robot.playerId(),
                                        robot.card(), robot.x(), robot.y(), robot.direction(),
                                        robot.replacement(), robot.damageTaken(), robot.rebooted(),
                                        robot.fellX(), robot.fellY())).toList(),
                                phase.checkpointEvents().stream().map(event -> new CheckpointEventResponse(
                                        event.playerId(), event.checkpointNumber())).toList(),
                                        phase.beams().stream().map(beam -> new LaserBeamResponse(beam.x(), beam.y(), beam.direction(),
                                                beam.endX(), beam.endY(), beam.beams(), beam.hitPlayerId(), beam.shooterPlayerId())).toList()))
                                .toList())).toList(), replay.revealedRegisters());
    }
}
