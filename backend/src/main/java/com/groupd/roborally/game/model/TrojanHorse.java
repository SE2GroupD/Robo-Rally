package com.groupd.roborally.game.model;

/**
 * A damage card that costs its player more SPAM when it activates. It is optional: it is only in a starting deck
 * when the host turned on "Trojan Horse card in starting decks" for the room. When it activates the player takes
 * {@link #SPAM_DAMAGE} SPAM cards (into the discard pile), it is removed from the deck, and the top card of the
 * deck is played in its register instead.
 */
public record TrojanHorse() implements DamageCard {

    /** SPAM cards the player takes each time a Trojan Horse activates. */
    public static final int SPAM_DAMAGE = 2;

    @Override
    public CardType type() {
        return CardType.TROJAN_HORSE;
    }
}
