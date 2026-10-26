package com.example.demo.service.engine;

import com.example.demo.model.Robot;
import com.example.demo.model.CardType;
import com.example.demo.model.ResolutionPhase;

import java.util.List;
import java.util.Map;

/** Plays each robot's programmed card for the current register. */
class CardPhase implements ActivationPhase {

    @Override
    public ResolutionPhase type() { return ResolutionPhase.CARD; }

    @Override
    public void activate(RoundContext ctx) {
        // TODO: activation order is currently join order; RoboRally uses antenna priority.
        for (Map.Entry<Robot, List<CardType>> entry : ctx.programmed().entrySet()) {
            List<CardType> registers = entry.getValue();
            if (ctx.registerNumber() > registers.size()) continue;

            Robot robot = entry.getKey();
            CardType card = registers.get(ctx.registerNumber() - 1);
            // AGAIN repeats the previous register; with nothing to repeat it does nothing.
            CardType effective = card == CardType.AGAIN ? ctx.lastEffective(robot) : card;
            if (effective != null) {
                apply(ctx, robot, effective);
                ctx.rememberEffective(robot, effective);
            }
            ctx.recordPlayed(robot, card);
        }
    }

    private void apply(RoundContext ctx, Robot robot, CardType card) {
        switch (card) {
            case MOVE_1 -> Movement.move(ctx, robot, robot.getDirection(), 1);
            case MOVE_2 -> Movement.move(ctx, robot, robot.getDirection(), 2);
            case MOVE_3 -> Movement.move(ctx, robot, robot.getDirection(), 3);
            case BACK_UP -> Movement.move(ctx, robot, robot.getDirection().opposite(), 1);
            case TURN_LEFT -> robot.turnLeft();
            case TURN_RIGHT -> robot.turnRight();
            case U_TURN -> robot.uTurn();
            default -> {
                // POWER_UP and damage cards don't move the robot.
            }
        }
    }
}
