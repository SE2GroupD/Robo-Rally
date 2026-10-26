package com.example.demo.service;

import com.example.demo.dto.PhaseStepDto;
import com.example.demo.dto.RegisterStepDto;
import com.example.demo.dto.RobotStateDto;
import com.example.demo.dto.RobotStepDto;
import com.example.demo.model.CardType;
import com.example.demo.model.ResolutionPhase;
import com.example.demo.model.Robot;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Builds the client replay of one round from the phases MovementResolver reports.
 * The CARD phase is always kept; later phases only if some robot moved or turned.
 */
final class RoundReplayRecorder {

    private final ActiveGame game;
    private final List<Robot> robots;
    private final Map<Integer, List<PhaseStepDto>> phasesByRegister = new TreeMap<>();
    private List<RobotStateDto> previous;

    RoundReplayRecorder(ActiveGame game, List<Robot> robots, List<RobotStateDto> starting) {
        this.game = game;
        this.robots = robots;
        this.previous = starting;
    }

    void record(int registerNumber, ResolutionPhase phase, Map<Robot, CardType> cardsPlayed) {
        List<RobotStateDto> now = GameDtoMapper.robotStates(game);
        if (phase != ResolutionPhase.CARD && now.equals(previous)) {
            return;
        }
        List<RobotStepDto> robotSteps = robots.stream()
                .map(r -> new RobotStepDto(
                        r.getPlayerId(),
                        cardsPlayed.get(r),
                        r.getPosition().x(),
                        r.getPosition().y(),
                        r.getDirection()))
                .toList();
        phasesByRegister.computeIfAbsent(registerNumber, k -> new ArrayList<>())
                .add(new PhaseStepDto(phase, robotSteps));
        previous = now;
    }

    List<RegisterStepDto> steps() {
        List<RegisterStepDto> steps = new ArrayList<>();
        phasesByRegister.forEach((registerNumber, phases) -> steps.add(new RegisterStepDto(registerNumber, phases)));
        return steps;
    }
}
