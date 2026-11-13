package com.groupd.roborally.game.model;

/**
 * Existing card that is not in domainModel.md: it does nothing until energy spaces exist.
 * Kept so the starting deck and the API stay unchanged.
 */
public record PowerUp() implements ProgrammingCard {
    @Override
    public CardType type() {
        return CardType.POWER_UP;
    }
}
