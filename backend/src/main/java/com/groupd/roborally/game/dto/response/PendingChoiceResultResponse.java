package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;

import java.util.List;

/** A player the round is waiting on: which card needs a choice, and what they can pick. */
public record PendingChoiceResultResponse(String playerId, int registerNumber, CardType card, List<CardType> options) {
    public PendingChoiceResultResponse {
        options = List.copyOf(options);
    }
}
