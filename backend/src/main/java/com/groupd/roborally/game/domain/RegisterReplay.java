package com.groupd.roborally.game.domain;

import java.util.List;

/** One register (1..5): its phases in order. Phases where nothing changed are omitted, except CARD. */
public record RegisterReplay(int registerNumber, List<PhaseReplay> phases) {
    public RegisterReplay {
        phases = List.copyOf(phases);
    }
}
