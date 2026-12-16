package com.groupd.roborally.game.model;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlayerMatTests {

    private static final int DECK_SIZE = 22;

    private static Map<Card, Long> counts(List<Card> cards) {
        return cards.stream().collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
    }

    @Test
    void verifyNewDeckHoldsTheTwentyStandardCardsAndTheTwoRoutines() {
        PlayerMat deck = new PlayerMat();

        assertEquals(DECK_SIZE, deck.getDrawPileSize());
        assertEquals(0, deck.getDiscardPileSize());
        assertTrue(deck.getCurrentHand().isEmpty());
        assertFalse(deck.isLockedIn());

        List<Card> everything = deck.drawCards(DECK_SIZE);
        assertEquals(Map.ofEntries(
                Map.entry(Card.MOVE_1, 4L), Map.entry(Card.MOVE_2, 3L), Map.entry(Card.MOVE_3, 2L),
                Map.entry(Card.BACK_UP, 2L), Map.entry(Card.TURN_LEFT, 3L), Map.entry(Card.TURN_RIGHT, 3L),
                Map.entry(Card.U_TURN, 1L), Map.entry(Card.POWER_UP, 1L), Map.entry(Card.AGAIN, 1L),
                Map.entry(Card.WEASEL_ROUTINE, 1L), Map.entry(Card.SANDBOX_ROUTINE, 1L)), counts(everything));
    }

    @Test
    void drawingMovesCardsFromTheDrawPileIntoTheHand() {
        PlayerMat deck = new PlayerMat();

        List<Card> hand = deck.drawCards(9);

        assertEquals(9, hand.size());
        assertEquals(hand, deck.getCurrentHand());
        assertEquals(DECK_SIZE - 9, deck.getDrawPileSize());
    }

    @Test
    void returnedHandIsACopy() {
        PlayerMat deck = new PlayerMat();

        List<Card> hand = deck.drawCards(9);
        hand.clear();

        assertEquals(9, deck.getCurrentHand().size());
    }

    @Test
    void verifyLockingInKeepsTheProgramAndDiscardsTheRest() {
        PlayerMat deck = new PlayerMat();
        List<Card> hand = deck.drawCards(9);
        List<Card> program = hand.subList(0, 5);

        deck.discardRemainingHand(program);

        assertTrue(deck.isLockedIn());
        assertEquals(program, deck.getLockedRegisters());
        assertTrue(deck.getCurrentHand().isEmpty());
        assertEquals(4, deck.getDiscardPileSize());
    }

    @Test
    void submittingACardNotInTheHandChangesNothing() {
        PlayerMat deck = new PlayerMat();
        List<Card> hand = deck.drawCards(5);
        Card missing = java.util.Arrays.stream(CardType.values()).map(Card::of)
                .filter(card -> !hand.contains(card))
                .findFirst().orElseThrow();
        List<Card> program = new ArrayList<>(hand.subList(0, 4));
        program.add(missing);

        var error = assertThrows(IllegalArgumentException.class, () -> deck.discardRemainingHand(program));

        assertTrue(error.getMessage().contains(missing.type().name()));
        assertFalse(deck.isLockedIn());
        assertEquals(hand, deck.getCurrentHand());
        assertTrue(deck.getLockedRegisters().isEmpty());
        assertEquals(0, deck.getDiscardPileSize());
    }

    @Test
    void submittingACardMoreTimesThanItWasDealtIsRejected() {
        PlayerMat deck = new PlayerMat();
        List<Card> hand = deck.drawCards(1);
        List<Card> twice = List.of(hand.getFirst(), hand.getFirst());

        assertThrows(IllegalArgumentException.class, () -> deck.discardRemainingHand(twice));
        assertEquals(hand, deck.getCurrentHand());
    }

    @Test
    void verifyPreparingForTheNextRoundDiscardsTheLockedProgram() {
        PlayerMat deck = new PlayerMat();
        List<Card> hand = deck.drawCards(9);
        deck.discardRemainingHand(hand.subList(0, 5));

        deck.prepareForNextRound();

        assertFalse(deck.isLockedIn());
        assertTrue(deck.getLockedRegisters().isEmpty());
        assertEquals(9, deck.getDiscardPileSize());
        assertEquals(DECK_SIZE, deck.getDrawPileSize() + deck.getDiscardPileSize());
    }

    @Test
    void drawingAgainUnlocksAndStartsAFreshHand() {
        PlayerMat deck = new PlayerMat();
        List<Card> hand = deck.drawCards(9);
        deck.discardRemainingHand(hand.subList(0, 5));

        deck.drawCards(9);

        assertFalse(deck.isLockedIn());
        assertTrue(deck.getLockedRegisters().isEmpty());
        assertEquals(9, deck.getCurrentHand().size());
    }

    @Test
    void verifyEmptyDrawPileIsRefilledFromTheDiscardPile() {
        PlayerMat deck = new PlayerMat();
        List<Card> firstHand = deck.drawCards(DECK_SIZE - 2);
        deck.discardRemainingHand(List.of());
        assertEquals(2, deck.getDrawPileSize());
        assertEquals(DECK_SIZE - 2, deck.getDiscardPileSize());

        List<Card> secondHand = deck.drawCards(9);

        assertEquals(9, secondHand.size());
        assertEquals(0, deck.getDiscardPileSize());
        assertEquals(DECK_SIZE - 9, deck.getDrawPileSize());
        assertEquals(DECK_SIZE, firstHand.size() + 2);
    }

    @Test
    void drawingMoreThanTheWholeDeckReturnsOnlyWhatExists() {
        PlayerMat deck = new PlayerMat();

        assertEquals(DECK_SIZE, deck.drawCards(DECK_SIZE + 5).size());
        assertEquals(0, deck.getDrawPileSize());
    }
    @Test
    void timeoutRejectsMalformedDraftWithoutChangingTheHand() {
        PlayerMat mat = new PlayerMat(List.of(Card.MOVE_1, Card.TURN_LEFT));
        mat.drawCards(1);
        var originalHand = List.copyOf(mat.getCurrentHand());

        assertThrows(IllegalArgumentException.class, () -> mat.completeProgramAtTimeout(List.of(Card.MOVE_1)));
        assertThrows(IllegalArgumentException.class, () -> mat.completeProgramAtTimeout(
                java.util.Arrays.asList(Card.TURN_RIGHT, null, null, null, null)));
        assertEquals(originalHand, mat.getCurrentHand());
        assertFalse(mat.isLockedIn());
    }

    @Test
    void timeoutRejectsInsufficientCardsWithoutDiscardingTheHand() {
        PlayerMat mat = new PlayerMat(List.of(Card.MOVE_1, Card.TURN_LEFT));
        mat.drawCards(1);
        assertThrows(IllegalStateException.class, () -> mat.completeProgramAtTimeout(
                java.util.Arrays.asList(null, null, null, null, null)));
        assertEquals(List.of(Card.MOVE_1), mat.getCurrentHand());
        assertEquals(1, mat.getDrawPileSize());
        assertEquals(0, mat.getDiscardPileSize());
        assertFalse(mat.isLockedIn());
    }

    @Test
    void timeoutKeepsSelectedCardsAndDrawsEmptyRegistersInOrder() {
        PlayerMat mat = new PlayerMat(List.of(Card.TURN_LEFT, Card.TURN_RIGHT, Card.U_TURN,
                Card.MOVE_1, Card.MOVE_2, Card.MOVE_3, Card.BACK_UP));
        mat.drawCards(3);
        List<Card> partial = java.util.Arrays.asList(null, Card.TURN_RIGHT, null, Card.TURN_LEFT, null);
        assertEquals(List.of(Card.MOVE_1, Card.TURN_RIGHT, Card.MOVE_2, Card.TURN_LEFT, Card.MOVE_3),
                mat.completeProgramAtTimeout(partial));
        assertEquals(List.of(Card.MOVE_1, Card.TURN_RIGHT, Card.MOVE_2, Card.TURN_LEFT, Card.MOVE_3), mat.getLockedRegisters());
        assertEquals(1, mat.getDiscardPileSize());
        assertTrue(mat.getCurrentHand().isEmpty());
        assertTrue(mat.isLockedIn());
    }

    @Test
    void timeoutNeverPlacesAnAgainInTheFirstRegister() {
        PlayerMat mat = new PlayerMat(List.of(Card.AGAIN, Card.MOVE_1, Card.MOVE_2, Card.MOVE_3, Card.BACK_UP, Card.U_TURN));
        assertEquals(List.of(Card.MOVE_1, Card.AGAIN, Card.MOVE_2, Card.MOVE_3, Card.BACK_UP),
                mat.completeProgramAtTimeout(java.util.Arrays.asList(null, null, null, null, null)));
    }

    @Test
    void timeoutReshufflesDiscardWhenDrawPileRunsOut() {
        PlayerMat mat = new PlayerMat(List.of(Card.TURN_LEFT, Card.TURN_RIGHT, Card.U_TURN, Card.MOVE_1, Card.MOVE_2));
        mat.drawCards(5);
        List<Card> completed = mat.completeProgramAtTimeout(java.util.Arrays.asList(Card.TURN_LEFT, null, null, null, null));
        assertEquals(Card.TURN_LEFT, completed.getFirst());
        assertEquals(5, completed.size());
        assertEquals(0, mat.getDiscardPileSize());
        assertTrue(mat.isLockedIn());
    }

}
