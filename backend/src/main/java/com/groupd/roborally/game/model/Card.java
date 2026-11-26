package com.groupd.roborally.game.model;

import java.util.List;

/**
 * Any card a player can hold (Card in domainModel.md). Cards are immutable values: two
 * Move(1) cards are equal, so piles and hands can simply be lists.
 */
public sealed interface Card permits ProgrammingCard, SpecialProgrammingCard, DamageCard {

    Move MOVE_1 = new Move(1);
    Move MOVE_2 = new Move(2);
    Move MOVE_3 = new Move(3);
    BackUp BACK_UP = new BackUp();
    Turn TURN_LEFT = new Turn(Turn.LEFT);
    Turn TURN_RIGHT = new Turn(Turn.RIGHT);
    Turn U_TURN = new Turn(Turn.U_TURN);
    PowerUp POWER_UP = new PowerUp();
    Again AGAIN = new Again();
    WeaselRoutine WEASEL_ROUTINE = new WeaselRoutine();
    SandboxRoutine SANDBOX_ROUTINE = new SandboxRoutine();
    Spam SPAM = new Spam();
    Worm WORM = new Worm();
    TrojanHorse TROJAN_HORSE = new TrojanHorse();

    /** The identifier this card has on the API. */
    CardType type();

    /** Damage cards come from taking damage; rooms that turned on the Worm or Trojan Horse option start with one of those. */
    default boolean isDamage() {
        return this instanceof DamageCard;
    }

    static Card of(CardType type) {
        if (type == null) throw new IllegalArgumentException("A card type is required.");
        return switch (type) {
            case MOVE_1 -> MOVE_1;
            case MOVE_2 -> MOVE_2;
            case MOVE_3 -> MOVE_3;
            case BACK_UP -> BACK_UP;
            case TURN_LEFT -> TURN_LEFT;
            case TURN_RIGHT -> TURN_RIGHT;
            case U_TURN -> U_TURN;
            case POWER_UP -> POWER_UP;
            case AGAIN -> AGAIN;
            case WEASEL_ROUTINE -> WEASEL_ROUTINE;
            case SANDBOX_ROUTINE -> SANDBOX_ROUTINE;
            case SPAM -> SPAM;
            case WORM -> WORM;
            case TROJAN_HORSE -> TROJAN_HORSE;
        };
    }

    static List<Card> allOf(List<CardType> types) {
        return types.stream().map(Card::of).toList();
    }

    static List<CardType> typesOf(List<? extends Card> cards) {
        return cards.stream().map(card -> card == null ? null : card.type()).toList();
    }
}
