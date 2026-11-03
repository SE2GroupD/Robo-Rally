package com.groupd.roborally.game.application;

import com.groupd.roborally.game.domain.CardType;

import java.util.List;

/** A player the round is waiting on: which card needs a choice, and what they can pick. */
public record PendingChoiceResultDto(String playerId, int registerNumber, CardType card, List<CardType> options) {
    public PendingChoiceResultDto {
        options = List.copyOf(options);
    }
}
