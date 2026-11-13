package com.groupd.roborally.game.model;

/** The basic damage card. The supply is unlimited, so new ones are simply created. */
public record Spam() implements DamageCard {
    @Override
    public CardType type() {
        return CardType.SPAM;
    }
}
