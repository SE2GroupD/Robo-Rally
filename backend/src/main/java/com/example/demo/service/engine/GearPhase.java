package com.example.demo.service.engine;

import com.example.demo.model.Robot;
import com.example.demo.model.GearRotation;
import com.example.demo.model.ResolutionPhase;

/** Gears rotate the robots standing on them. */
class GearPhase implements ActivationPhase {

    @Override
    public ResolutionPhase type() { return ResolutionPhase.GEAR; }

    @Override
    public void activate(RoundContext ctx) {
        for (Robot robot : ctx.robots()) {
            GearRotation gear = ctx.board().gearAt(robot.getPosition());
            if (gear == GearRotation.CLOCKWISE) {
                robot.turnRight();
            } else if (gear == GearRotation.COUNTERCLOCKWISE) {
                robot.turnLeft();
            }
        }
    }
}
