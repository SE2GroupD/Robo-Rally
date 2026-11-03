package com.example.demo.game.api;

import com.example.demo.game.domain.CardType;

/** The action a player picked for an interactive card, e.g. TURN_RIGHT for Weasel Routine or MOVE_2 for Sandbox Routine. */
public record ChoiceRequest(CardType choice) {
}
