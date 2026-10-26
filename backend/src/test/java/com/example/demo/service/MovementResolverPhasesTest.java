package com.example.demo.service;

import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.GameBoard;
import com.example.demo.model.Position;
import com.example.demo.model.ResolutionPhase;
import com.example.demo.model.Robot;

import com.example.demo.service.engine.ActivationPhase;
import com.example.demo.service.engine.MovementResolver;
import com.example.demo.service.engine.RoundContext;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MovementResolverPhasesTest {

    private static Map<Robot, List<CardType>> program(Robot robot) {
        return Map.of(robot, List.of(CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP,
                CardType.POWER_UP, CardType.POWER_UP));
    }

    @Test
    void standardOrderIsCardsBeltsPanelsGears() {
        List<ResolutionPhase> order = MovementResolver.standardPhases().stream().map(ActivationPhase::type).toList();

        assertEquals(List.of(ResolutionPhase.CARD, ResolutionPhase.EXPRESS_BELT, ResolutionPhase.BELT,
                ResolutionPhase.PUSH_PANEL, ResolutionPhase.GEAR), order);
    }

    @Test
    void anAddedPhaseRunsOncePerRegisterAfterTheStandardOnes() {
        List<Integer> activations = new ArrayList<>();
        List<ResolutionPhase> reported = new ArrayList<>();
        ActivationPhase custom = new ActivationPhase() {
            @Override public ResolutionPhase type() { return ResolutionPhase.GEAR; }
            @Override public void activate(RoundContext ctx) { activations.add(ctx.registerNumber()); }
        };
        List<ActivationPhase> phases = new ArrayList<>(MovementResolver.standardPhases());
        phases.add(custom);
        Robot robot = new Robot("r", new Position(0, 0), Direction.EAST);

        new MovementResolver(phases).resolveRound(new GameBoard(3, 3, List.of(), List.of()), program(robot),
                (register, phase, cards) -> { if (register == 1) reported.add(phase); });

        assertEquals(List.of(1, 2, 3, 4, 5), activations);
        assertEquals(6, reported.size());
        assertEquals(ResolutionPhase.GEAR, reported.getLast());
    }

    @Test
    void shouldContinueIsCheckedAfterEveryRegister() {
        List<Integer> seen = new ArrayList<>();
        Robot robot = new Robot("r", new Position(0, 0), Direction.EAST);

        new MovementResolver().resolveRound(new GameBoard(3, 3, List.of(), List.of()), program(robot),
                (register, phase, cards) -> seen.add(register), () -> false);

        assertEquals(List.of(1, 1, 1, 1, 1), seen); // stopped after register 1's five phases
    }
}
