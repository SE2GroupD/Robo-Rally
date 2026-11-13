package com.groupd.roborally.game.model;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** SPAM damage cards on a player's mat. */
class PlayerMatDamageTests {

    private static final int DECK_SIZE = 22;

    private static long countSpam(List<Card> cards) {
        return cards.stream().filter(card -> card instanceof Spam).count();
    }

    @Test
    void damageCardsAreDamageAndProgrammingCardsAreNot() {
        assertTrue(Card.SPAM.isDamage());
        assertTrue(Card.of(CardType.SPAM) instanceof DamageCard);
        assertFalse(Card.MOVE_1.isDamage());
        assertFalse(Card.WEASEL_ROUTINE.isDamage());
        assertEquals(CardType.SPAM, Card.SPAM.type());
    }

    @Test
    void everyCardTypeConvertsToACardAndBack() {
        for (CardType type : CardType.values()) {
            assertEquals(type, Card.of(type).type());
        }
    }

    @Test
    void takingDamagePutsSpamCardsInTheDiscardPileAndNotTheDeck() {
        PlayerMat mat = new PlayerMat();

        mat.takeDamage(Card.SPAM, 2);

        assertEquals(2, mat.getDiscardPileSize());
        assertEquals(DECK_SIZE, mat.getDrawPileSize());
        assertEquals(2, countSpam(mat.getDiscardPile()));
    }

    @Test
    void spamIsShuffledIntoTheDrawPileWithTheDiscardPileAndCanBeDrawn() {
        PlayerMat mat = new PlayerMat();
        mat.takeDamage(Card.SPAM, 2);

        // Drawing the whole deck empties the draw pile; the next card needs the reshuffle.
        mat.drawCards(DECK_SIZE);
        mat.discardRemainingHand(List.of());
        List<Card> next = mat.drawCards(DECK_SIZE + 2);

        assertEquals(DECK_SIZE + 2, next.size());
        assertEquals(2, countSpam(next));
        assertEquals(0, mat.getDiscardPileSize());
    }

    @Test
    void spamCanBeProgrammedInAnyRegisterLikeAProgrammingCard() {
        PlayerMat mat = new PlayerMat();
        mat.putOnTopOfDrawPile(List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        List<Card> hand = mat.drawCards(9);

        List<Card> program = List.of(Card.MOVE_1, Card.MOVE_1, Card.SPAM, Card.MOVE_1, Card.MOVE_1);
        mat.discardRemainingHand(program);

        assertEquals(program, mat.getLockedRegisters());
        assertTrue(mat.isLockedIn());
        assertEquals(4, mat.getDiscardPileSize()); // the four unplayed cards
        assertEquals(9, hand.size());
    }

    @Test
    void unplayedSpamInTheHandIsDiscardedAndStaysInTheDeck() {
        PlayerMat mat = new PlayerMat();
        mat.putOnTopOfDrawPile(List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        mat.drawCards(9);

        mat.discardRemainingHand(List.of(Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));

        assertEquals(1, countSpam(mat.getDiscardPile()));
    }

    @Test
    void anActivatedSpamIsRemovedAndTheTopCardOfTheDeckIsPlayedInstead() {
        PlayerMat mat = new PlayerMat();
        mat.putOnTopOfDrawPile(List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        mat.drawCards(9);
        mat.discardRemainingHand(List.of(Card.MOVE_1, Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        mat.putOnTopOfDrawPile(List.of(Card.TURN_LEFT));
        int drawBefore = mat.getDrawPileSize();

        PlayerMat.DamageReplacement replacement = mat.activateDamageCard(2);

        assertEquals(Card.TURN_LEFT, replacement.played());
        assertEquals(1, replacement.damageCardsRemoved());
        assertEquals(drawBefore - 1, mat.getDrawPileSize());

        mat.prepareForNextRound();
        // Played cards and the replacement are discarded; the spam is gone for good.
        assertEquals(0, countSpam(mat.getDiscardPile()));
        // 4 unplayed hand cards + 4 played registers (the spam is not among them) + the replacement
        assertEquals(4 + 4 + 1, mat.getDiscardPileSize());
        assertTrue(mat.getDiscardPile().contains(Card.TURN_LEFT));
    }

    @Test
    void aReplacementThatIsAlsoSpamIsRemovedTooUntilANonDamageCardIsPlayed() {
        PlayerMat mat = new PlayerMat();
        mat.putOnTopOfDrawPile(List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        mat.drawCards(9);
        mat.discardRemainingHand(List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        mat.putOnTopOfDrawPile(List.of(Card.SPAM, Card.SPAM, Card.MOVE_3));

        PlayerMat.DamageReplacement replacement = mat.activateDamageCard(1);

        assertEquals(Card.MOVE_3, replacement.played());
        assertEquals(3, replacement.damageCardsRemoved());
        mat.prepareForNextRound();
        assertEquals(0, countSpam(mat.getDiscardPile()));
        assertTrue(mat.getDiscardPile().contains(Card.MOVE_3));
    }

    @Test
    void whenTheDrawPileRunsOutTheDiscardPileIsShuffledInForTheReplacement() {
        PlayerMat mat = new PlayerMat();
        mat.drawCards(DECK_SIZE); // hand holds everything; draw pile is empty
        mat.discardRemainingHand(List.of());
        mat.drawCards(0);
        // discard pile now holds 22 cards, draw pile is empty
        mat.takeDamage(Card.SPAM, 1);
        List<Card> program = new ArrayList<>(List.of(Card.SPAM));
        mat.getCurrentHand().add(Card.SPAM);
        mat.discardRemainingHand(program);

        PlayerMat.DamageReplacement replacement = mat.activateDamageCard(1);

        // The discard pile (22 cards and one more SPAM) was shuffled in; SPAM cards are skipped.
        assertFalse(replacement.played() == null);
        assertFalse(replacement.played().isDamage());
        assertEquals(0, mat.getDiscardPileSize());
    }

    @Test
    void withNoCardsLeftNothingIsPlayed() {
        PlayerMat mat = new PlayerMat(List.of(Card.SPAM, Card.SPAM));
        mat.drawCards(2);
        mat.discardRemainingHand(List.of(Card.SPAM, Card.SPAM));
        assertEquals(0, mat.getDrawPileSize());
        assertEquals(0, mat.getDiscardPileSize());

        PlayerMat.DamageReplacement replacement = mat.activateDamageCard(1);

        assertNull(replacement.played());
        assertEquals(1, replacement.damageCardsRemoved());
    }

    @Test
    void discardingRegistersFromRebootSendsOnlyUnactivatedCardsToTheDiscardPile() {
        PlayerMat mat = new PlayerMat();
        mat.putOnTopOfDrawPile(List.of(Card.MOVE_1, Card.MOVE_2, Card.MOVE_3, Card.SPAM, Card.TURN_LEFT, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        mat.drawCards(9);
        mat.discardRemainingHand(List.of(Card.MOVE_1, Card.MOVE_2, Card.MOVE_3, Card.SPAM, Card.TURN_LEFT));
        int before = mat.getDiscardPileSize();

        mat.discardRegistersFrom(3);

        assertEquals(before + 3, mat.getDiscardPileSize());
        assertEquals(1, countSpam(mat.getDiscardPile())); // damage in a discarded register stays in the deck

        mat.prepareForNextRound(); // registers 1 and 2 follow, nothing is discarded twice
        assertEquals(before + 5, mat.getDiscardPileSize());
    }
}
