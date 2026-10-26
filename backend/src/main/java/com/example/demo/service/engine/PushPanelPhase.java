package com.example.demo.service.engine;

import com.example.demo.model.Robot;
import com.example.demo.model.Position;
import com.example.demo.model.PushPanel;
import com.example.demo.model.ResolutionPhase;

import java.util.LinkedHashMap;
import java.util.Map;

/** Push panels active in the current register push robots one tile. */
class PushPanelPhase implements ActivationPhase {

    @Override
    public ResolutionPhase type() { return ResolutionPhase.PUSH_PANEL; }

    @Override
    public void activate(RoundContext ctx) {
        Map<Robot, Position> moves = new LinkedHashMap<>();
        for (Robot robot : ctx.robots()) {
            PushPanel panel = ctx.board().pushPanelAt(robot.getPosition());
            if (panel == null || !panel.isActiveIn(ctx.registerNumber())) continue;
            if (!ctx.board().canMove(robot.getPosition(), panel.direction())) continue; // wall or edge
            moves.put(robot, robot.getPosition().moveIn(panel.direction(), 1));
        }
        Movement.applyMoves(ctx, moves);
    }
}
