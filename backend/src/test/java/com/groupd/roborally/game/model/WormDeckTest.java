package com.groupd.roborally.game.model;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class WormDeckTest {

    private static long wormsIn(PlayerMat mat) {
        List<Card> all = new ArrayList<>(mat.getDrawPile());
        all.addAll(mat.getDiscardPile());
        all.addAll(mat.getCurrentHand());
        return all.stream().filter(card -> card instanceof Worm).count();
    }

    private static int cardsIn(PlayerMat mat) {
        return mat.getDrawPileSize() + mat.getDiscardPileSize() + mat.getCurrentHand().size();
    }

    /** The default starting deck: 22 cards (the 20 of the board game plus the Weasel and Sandbox Routines). */
    private static final int DEFAULT_DECK_SIZE = 22;

    @Test
    void startingDeckHasNoWormByDefault() {
        PlayerMat mat = new PlayerMat();
        assertEquals(DEFAULT_DECK_SIZE, cardsIn(mat));
        assertEquals(0, wormsIn(mat));
    }

    @Test
    void startingDeckHasOneWormInAdditionToTheDefaultCardsWhenTheOptionIsOn() {
        PlayerMat mat = new PlayerMat(true);
        assertEquals(DEFAULT_DECK_SIZE + 1, cardsIn(mat));
        assertEquals(1, wormsIn(mat));
        assertEquals(DEFAULT_DECK_SIZE, mat.getDrawPile().stream().filter(card -> !(card instanceof Worm)).count());
    }

    @Test
    void sessionBuildsDecksFromTheOption() {
        GameSession session = new GameSession(new GameMap(3, 3, List.of()));
        session.addPlayer("with", new Position(0, 0), Direction.EAST, true);
        session.addPlayer("without", new Position(1, 1), Direction.EAST);
        assertEquals(DEFAULT_DECK_SIZE + 1, cardsIn(session.getPlayerMat("with")));
        assertEquals(DEFAULT_DECK_SIZE, cardsIn(session.getPlayerMat("without")));
    }

    @Test
    void wormIsADamageCardWithItsOwnType() {
        assertTrue(Card.WORM.isDamage());
        assertEquals(CardType.WORM, Card.WORM.type());
        assertEquals(Card.WORM, Card.of(CardType.WORM));
    }

    @Test
    void unplayedWormIsDiscardedLikeSpam() {
        PlayerMat mat = new PlayerMat(List.of(Card.WORM, Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1,
                Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        List<Card> hand = mat.drawCards(9);
        mat.discardRemainingHand(List.of(Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        assertEquals(9, hand.size());
        assertEquals(1, wormsIn(mat)); // the two damage cards sit in the discard pile
        assertEquals(4, mat.getDiscardPileSize());
        mat.prepareForNextRound();
        assertEquals(1, wormsIn(mat));
        assertEquals(9, cardsIn(mat));
    }

    @Test
    void activatedWormLeavesTheDeckAndIsNotReplaced() {
        PlayerMat mat = new PlayerMat(List.of(Card.WORM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1,
                Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.TURN_LEFT));
        mat.drawCards(9);
        mat.discardRemainingHand(List.of(Card.WORM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        int drawBefore = mat.getDrawPileSize();

        mat.activateWorm(1);

        assertEquals(drawBefore, mat.getDrawPileSize()); // no card was drawn to replace it
        mat.prepareForNextRound();
        assertEquals(0, wormsIn(mat));
        assertFalse(mat.getDiscardPile().contains(Card.WORM));
        assertEquals(9, cardsIn(mat)); // 10 cards at the start, the Worm is gone
    }

    @Test
    void wormDrawnAsReplacementIsReturnedAndRemoved() {
        PlayerMat mat = new PlayerMat(List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1,
                Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.SPAM, Card.WORM, Card.MOVE_2));
        mat.drawCards(9);
        mat.discardRemainingHand(List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));

        PlayerMat.DamageReplacement result = mat.activateDamageCard(1);

        assertEquals(Card.WORM, result.played());
        assertEquals(3, result.damageCardsRemoved()); // the programmed SPAM, the SPAM under it, the Worm
        mat.prepareForNextRound();
        assertEquals(0, wormsIn(mat));
        assertEquals(1, mat.getDrawPileSize()); // MOVE_2 was never touched
    }
}
