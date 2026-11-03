package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.RoundReplay;
import com.groupd.roborally.game.domain.RobotSnapshot;

/** Converts immutable domain replay values to the existing public JSON representation. */
public final class RoundReplayMapper {
    private RoundReplayMapper() {}

    public static RobotStateDto mapToRobotStateDto(RobotSnapshot robot) {
        return new RobotStateDto(robot.playerId(), robot.x(), robot.y(), robot.direction());
    }

    public static RoundReplayDto mapToRoundReplayDto(RoundReplay replay) {
        if (replay == null) return null;
        return new RoundReplayDto(replay.round(),
                replay.startingRobots().stream().map(RoundReplayMapper::mapToRobotStateDto).toList(),
                replay.steps().stream().map(register -> new RegisterStepDto(register.registerNumber(),
                        register.phases().stream().map(phase -> new PhaseStepDto(phase.phase(),
                                phase.robots().stream().map(robot -> new RobotStepDto(robot.playerId(),
                                        robot.card(), robot.x(), robot.y(), robot.direction())).toList()))
                                .toList())).toList());
    }
}
