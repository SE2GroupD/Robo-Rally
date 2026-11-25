package com.groupd.roborally.game.model;

/**
 * A damage card. It can be programmed like any card and is discarded unplayed like any card, but when its
 * register activates it is removed from the deck: a {@link Spam} is replaced by the top card of the deck,
 * a {@link TrojanHorse} gives its player 2 SPAM and is replaced by the top card of the deck, and a {@link Worm}
 * reboots its robot and is replaced by nothing.
 */
public sealed interface DamageCard extends Card permits Spam, Worm, TrojanHorse {
}
