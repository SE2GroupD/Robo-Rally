package com.example.demo.game.api;

import com.example.demo.game.domain.RoundReplay;
import com.example.demo.game.domain.RobotSnapshot;

/** Converts immutable domain replay values to the existing public JSON representation. */
public final class ReplayMapper {
    private ReplayMapper() {}

    public static RobotStateDto robot(RobotSnapshot robot) {
        return new RobotStateDto(robot.playerId(), robot.x(), robot.y(), robot.direction());
    }

    public static TurnResolutionDto toDto(RoundReplay replay) {
        if (replay == null) return null;
        return new TurnResolutionDto(replay.round(),
                replay.startingRobots().stream().map(ReplayMapper::robot).toList(),
                replay.steps().stream().map(register -> new RegisterStepDto(register.registerNumber(),
                        register.phases().stream().map(phase -> new PhaseStepDto(phase.phase(),
                                phase.robots().stream().map(robot -> new RobotStepDto(robot.playerId(),
                                        robot.card(), robot.x(), robot.y(), robot.direction())).toList()))
                                .toList())).toList());
    }
}
