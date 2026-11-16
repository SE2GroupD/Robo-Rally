package com.groupd.roborally.game.model;

/** Becomes any move, back up or turn card of the player's choice. */
public record SandboxRoutine() implements SpecialProgrammingCard {
    @Override
    public CardType type() {
        return CardType.SANDBOX_ROUTINE;
    }
}
