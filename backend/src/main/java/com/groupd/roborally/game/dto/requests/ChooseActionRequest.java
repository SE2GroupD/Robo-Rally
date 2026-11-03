package com.groupd.roborally.game.dto.requests;

import com.groupd.roborally.game.model.CardType;

/** The action a player picked for an interactive card, e.g. TURN_RIGHT for Weasel Routine or MOVE_2 for Sandbox Routine. */
public record ChooseActionRequest(CardType choice) {
}
