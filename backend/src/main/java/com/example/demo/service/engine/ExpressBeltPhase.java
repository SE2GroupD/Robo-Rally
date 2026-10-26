package com.example.demo.service.engine;

import com.example.demo.model.ResolutionPhase;

/** Blue (express) belts move robots one tile. */
class ExpressBeltPhase implements ActivationPhase {

    @Override
    public ResolutionPhase type() { return ResolutionPhase.EXPRESS_BELT; }

    @Override
    public void activate(RoundContext ctx) {
        Movement.moveOnBelts(ctx, true);
    }
}
