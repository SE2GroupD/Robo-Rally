package com.example.demo.service.engine;

import com.example.demo.model.ResolutionPhase;

/**
 * Every belt, blue and green, moves robots one tile, as in the official rules
 * (so blue belts move a robot two tiles per register in total).
 */
class BeltPhase implements ActivationPhase {

    @Override
    public ResolutionPhase type() { return ResolutionPhase.BELT; }

    @Override
    public void activate(RoundContext ctx) {
        Movement.moveOnBelts(ctx, false);
    }
}
