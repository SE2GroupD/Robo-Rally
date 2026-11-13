package com.groupd.roborally.game.model;

/** Becomes a turn (left, right or u-turn) of the player's choice. */
public record WeaselRoutine() implements SpecialProgrammingCard {
    @Override
    public CardType type() {
        return CardType.WEASEL_ROUTINE;
    }
}
