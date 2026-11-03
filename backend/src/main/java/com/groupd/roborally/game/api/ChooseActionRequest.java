package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.CardType;

/** The action a player picked for an interactive card, e.g. TURN_RIGHT for Weasel Routine or MOVE_2 for Sandbox Routine. */
public record ChooseActionRequest(CardType choice) {
}
