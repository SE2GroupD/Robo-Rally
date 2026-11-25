package com.groupd.roborally.game.model;

/**
 * Stable identifier of every card kind. This is what travels over the API (hand,
 * registers, choices, replay); the game itself works with the {@link Card}
 * hierarchy from the domain model. Convert with {@link Card#of(CardType)} and {@link Card#type()}.
 */
public enum CardType {
    // Programming cards
    MOVE_1,
    MOVE_2,
    MOVE_3,
    BACK_UP,
    TURN_LEFT,
    TURN_RIGHT,
    U_TURN,
    POWER_UP,
    AGAIN,

    // Special programming cards
    WEASEL_ROUTINE,
    SANDBOX_ROUTINE,

    // Damage cards
    SPAM,
    WORM,
    TROJAN_HORSE
}
