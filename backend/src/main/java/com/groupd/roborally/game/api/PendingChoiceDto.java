package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.CardType;

import java.util.List;

/** A player the round is waiting on: which card needs a choice, and what they can pick. */
public record PendingChoiceDto(String playerId, int registerNumber, CardType card, List<CardType> options) {
}
