package com.example.demo.game;

import com.example.demo.model.CardType;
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

class ProgrammingDeckTests {

    private static final int DECK_SIZE = 22;

    private static Map<CardType, Long> counts(List<CardType> cards) {
        return cards.stream().collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
    }

    @Test
    void newDeckHoldsTheTwentyStandardCardsAndTheTwoRoutines() {
        ProgrammingDeck deck = new ProgrammingDeck();

        assertEquals(DECK_SIZE, deck.getDrawPileSize());
        assertEquals(0, deck.getDiscardPileSize());
        assertTrue(deck.getCurrentHand().isEmpty());
        assertFalse(deck.isLockedIn());

        List<CardType> everything = deck.drawCards(DECK_SIZE);
        assertEquals(Map.ofEntries(
                Map.entry(CardType.MOVE_1, 4L), Map.entry(CardType.MOVE_2, 3L), Map.entry(CardType.MOVE_3, 2L),
                Map.entry(CardType.BACK_UP, 2L), Map.entry(CardType.TURN_LEFT, 3L), Map.entry(CardType.TURN_RIGHT, 3L),
                Map.entry(CardType.U_TURN, 1L), Map.entry(CardType.POWER_UP, 1L), Map.entry(CardType.AGAIN, 1L),
                Map.entry(CardType.WEASEL_ROUTINE, 1L), Map.entry(CardType.SANDBOX_ROUTINE, 1L)), counts(everything));
    }

    @Test
    void drawingMovesCardsFromTheDrawPileIntoTheHand() {
        ProgrammingDeck deck = new ProgrammingDeck();

        List<CardType> hand = deck.drawCards(9);

        assertEquals(9, hand.size());
        assertEquals(hand, deck.getCurrentHand());
        assertEquals(DECK_SIZE - 9, deck.getDrawPileSize());
    }

    @Test
    void returnedHandIsACopy() {
        ProgrammingDeck deck = new ProgrammingDeck();

        List<CardType> hand = deck.drawCards(9);
        hand.clear();

        assertEquals(9, deck.getCurrentHand().size());
    }

    @Test
    void lockingInKeepsTheProgramAndDiscardsTheRest() {
        ProgrammingDeck deck = new ProgrammingDeck();
        List<CardType> hand = deck.drawCards(9);
        List<CardType> program = hand.subList(0, 5);

        deck.discardRemainingHand(program);

        assertTrue(deck.isLockedIn());
        assertEquals(program, deck.getLockedRegisters());
        assertTrue(deck.getCurrentHand().isEmpty());
        assertEquals(4, deck.getDiscardPileSize());
    }

    @Test
    void submittingACardNotInTheHandChangesNothing() {
        ProgrammingDeck deck = new ProgrammingDeck();
        List<CardType> hand = deck.drawCards(5);
        CardType missing = java.util.Arrays.stream(CardType.values())
                .filter(card -> !hand.contains(card))
                .findFirst().orElseThrow();
        List<CardType> program = new ArrayList<>(hand.subList(0, 4));
        program.add(missing);

        var error = assertThrows(IllegalArgumentException.class, () -> deck.discardRemainingHand(program));

        assertTrue(error.getMessage().contains(missing.name()));
        assertFalse(deck.isLockedIn());
        assertEquals(hand, deck.getCurrentHand());
        assertTrue(deck.getLockedRegisters().isEmpty());
        assertEquals(0, deck.getDiscardPileSize());
    }

    @Test
    void submittingACardMoreTimesThanItWasDealtIsRejected() {
        ProgrammingDeck deck = new ProgrammingDeck();
        List<CardType> hand = deck.drawCards(1);
        List<CardType> twice = List.of(hand.getFirst(), hand.getFirst());

        assertThrows(IllegalArgumentException.class, () -> deck.discardRemainingHand(twice));
        assertEquals(hand, deck.getCurrentHand());
    }

    @Test
    void preparingForTheNextRoundDiscardsTheLockedProgram() {
        ProgrammingDeck deck = new ProgrammingDeck();
        List<CardType> hand = deck.drawCards(9);
        deck.discardRemainingHand(hand.subList(0, 5));

        deck.prepareForNextRound();

        assertFalse(deck.isLockedIn());
        assertTrue(deck.getLockedRegisters().isEmpty());
        assertEquals(9, deck.getDiscardPileSize());
        assertEquals(DECK_SIZE, deck.getDrawPileSize() + deck.getDiscardPileSize());
    }

    @Test
    void drawingAgainUnlocksAndStartsAFreshHand() {
        ProgrammingDeck deck = new ProgrammingDeck();
        List<CardType> hand = deck.drawCards(9);
        deck.discardRemainingHand(hand.subList(0, 5));

        deck.drawCards(9);

        assertFalse(deck.isLockedIn());
        assertTrue(deck.getLockedRegisters().isEmpty());
        assertEquals(9, deck.getCurrentHand().size());
    }

    @Test
    void emptyDrawPileIsRefilledFromTheDiscardPile() {
        ProgrammingDeck deck = new ProgrammingDeck();
        List<CardType> firstHand = deck.drawCards(DECK_SIZE - 2);
        deck.discardRemainingHand(List.of());
        assertEquals(2, deck.getDrawPileSize());
        assertEquals(DECK_SIZE - 2, deck.getDiscardPileSize());

        List<CardType> secondHand = deck.drawCards(9);

        assertEquals(9, secondHand.size());
        assertEquals(0, deck.getDiscardPileSize());
        assertEquals(DECK_SIZE - 9, deck.getDrawPileSize());
        assertEquals(DECK_SIZE, firstHand.size() + 2);
    }

    @Test
    void drawingMoreThanTheWholeDeckReturnsOnlyWhatExists() {
        ProgrammingDeck deck = new ProgrammingDeck();

        assertEquals(DECK_SIZE, deck.drawCards(DECK_SIZE + 5).size());
        assertEquals(0, deck.getDrawPileSize());
    }
}
