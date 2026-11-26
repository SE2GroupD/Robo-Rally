package com.groupd.roborally.game.model;

/**
 * A damage card that reboots its robot when it activates. It is optional: it is only in a starting deck
 * when the host turned on "Worm card in starting decks" for the room. When the Worm activates it is
 * removed from the deck, no replacement card is played, and the robot reboots like one that fell.
 */
public record Worm() implements DamageCard {
    @Override
    public CardType type() {
        return CardType.WORM;
    }
}
