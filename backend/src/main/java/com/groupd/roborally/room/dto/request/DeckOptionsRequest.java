package com.groupd.roborally.room.dto.request;

/** The damage cards in every player's starting deck; a field left out keeps its current value. */
public record DeckOptionsRequest(Boolean wormInStartingDecks, Boolean trojanHorseInStartingDecks) { }
