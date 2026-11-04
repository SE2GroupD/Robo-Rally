package com.groupd.roborally.game.dto.request;

import com.groupd.roborally.game.model.CardType;

/** The action a player picked for an interactive card, e.g. TURN_RIGHT for Weasel Routine or MOVE_2 for Sandbox Routine. */
public record ChooseActionRequest(CardType choice, Integer expectedRound) {
    public ChooseActionRequest(CardType choice) { this(choice, null); }

}
