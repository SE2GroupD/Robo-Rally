package com.example.demo.dto;

import com.example.demo.model.CardType;

/** The action a player picked for an interactive card, e.g. TURN_RIGHT for Weasel Routine or MOVE_2 for Sandbox Routine. */
public record ChoiceRequest(CardType choice) {
}
