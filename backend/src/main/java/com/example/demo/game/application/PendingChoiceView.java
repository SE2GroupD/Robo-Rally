package com.example.demo.game.application;

import com.example.demo.game.domain.CardType;

import java.util.List;

/** A player the round is waiting on: which card needs a choice, and what they can pick. */
public record PendingChoiceView(String playerId, int registerNumber, CardType card, List<CardType> options) {
    public PendingChoiceView {
        options = List.copyOf(options);
    }
}
