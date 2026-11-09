package com.groupd.roborally.support;

import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.service.ProgramSubmission;

import java.util.List;

/**
 * A known hand for tests that need a round to resolve. A dealt hand is random, and a program built from it can
 * push a robot off the board or into a pit: it then reboots and the round waits for its player to pick a facing.
 * Turn cards never move a robot and need no choice, so these rounds always resolve in one go.
 */
public final class SafeHands {

    /** Nine cards, as many as a dealt hand. */
    public static final List<CardType> HAND = List.of(
            CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT,
            CardType.TURN_RIGHT, CardType.TURN_RIGHT, CardType.TURN_RIGHT,
            CardType.U_TURN, CardType.POWER_UP, CardType.POWER_UP);

    /** Five of the cards in {@link #HAND}. */
    public static final List<CardType> PROGRAM = List.of(
            CardType.TURN_LEFT, CardType.TURN_RIGHT, CardType.TURN_LEFT, CardType.TURN_RIGHT, CardType.U_TURN);

    private SafeHands() {
    }

    /** Swaps the hand that was dealt for {@link #HAND} and returns a program that can be submitted from it. */
    public static ProgramSubmission replaceHand(PlayerMat playerMat) {
        playerMat.getCurrentHand().clear();
        playerMat.getCurrentHand().addAll(Card.allOf(HAND));
        return new ProgramSubmission(PROGRAM);
    }
}
