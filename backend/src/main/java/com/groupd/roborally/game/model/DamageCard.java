package com.groupd.roborally.game.model;

/**
 * A card a robot gets from damage. It can be programmed like any card, but when its register
 * activates it is removed from the deck and the top card of the deck is played instead.
 */
public sealed interface DamageCard extends Card permits Spam {
}
