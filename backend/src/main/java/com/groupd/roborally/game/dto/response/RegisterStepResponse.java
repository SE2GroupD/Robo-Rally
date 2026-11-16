package com.groupd.roborally.game.dto.response;

import java.util.List;

/** One register (1..5): its phases in order. Phases where nothing changed are omitted, except CARD. */
public record RegisterStepResponse(int registerNumber, List<PhaseStepResponse> phases) {
}
