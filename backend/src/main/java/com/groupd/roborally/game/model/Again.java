package com.groupd.roborally.game.model;

/** Repeat the card of the previous register. */
public record Again() implements ProgrammingCard {
    @Override
    public CardType type() {
        return CardType.AGAIN;
    }
}
