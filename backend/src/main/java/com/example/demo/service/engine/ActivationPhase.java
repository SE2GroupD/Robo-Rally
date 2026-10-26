package com.example.demo.service.engine;

import com.example.demo.model.ResolutionPhase;

/**
 * One step of a register's activation (cards, belts, panels, gears, and later lasers,
 * energy...). MovementResolver runs its phases in list order for each register, so adding
 * a rule means adding a class, not editing the others.
 */
public interface ActivationPhase {

    /** Reported to the replay callback after this phase has run. */
    ResolutionPhase type();

    void activate(RoundContext ctx);
}
