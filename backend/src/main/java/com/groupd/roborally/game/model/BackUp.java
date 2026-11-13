package com.groupd.roborally.game.model;

/** Move one space backwards without turning. */
public record BackUp() implements ProgrammingCard {
    @Override
    public CardType type() {
        return CardType.BACK_UP;
    }
}
