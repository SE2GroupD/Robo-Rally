package com.groupd.roborally.game.model;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class TrojanHorseDeckTest {

    /** The default starting deck: 22 cards (the 20 of the board game plus the Weasel and Sandbox Routines). */
    private static final int DEFAULT_DECK_SIZE = 22;

    private static long count(PlayerMat mat, Card card) {
        List<Card> all = new ArrayList<>(mat.getDrawPile());
        all.addAll(mat.getDiscardPile());
        all.addAll(mat.getCurrentHand());
        return all.stream().filter(c -> c == card).count();
    }

    private static int cardsIn(PlayerMat mat) {
        return mat.getDrawPileSize() + mat.getDiscardPileSize() + mat.getCurrentHand().size();
    }

    private static List<Card> nine(Card... first) {
        List<Card> cards = new ArrayList<>(List.of(first));
        while (cards.size() < 9) cards.add(Card.MOVE_1);
        return cards;
    }

    /** A mat whose first register holds a Trojan Horse and whose draw pile is {@code drawPile} (after the hand of nine). */
    private static PlayerMat matWithTrojanHorseInRegister1(List<Card> drawPile, List<Card> discardPile) {
        List<Card> registers = List.of(Card.TROJAN_HORSE, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1);
        return PlayerMat.restore(drawPile, discardPile, List.of(), registers, true);
    }

    @Test
    void startingDeckHasNoTrojanHorseByDefault() {
        PlayerMat mat = new PlayerMat();
        assertEquals(DEFAULT_DECK_SIZE, cardsIn(mat));
        assertEquals(0, count(mat, Card.TROJAN_HORSE));
    }

    @Test
    void startingDeckHasOneTrojanHorseInAdditionToTheDefaultCardsWhenTheOptionIsOn() {
        PlayerMat mat = new PlayerMat(false, true);
        assertEquals(DEFAULT_DECK_SIZE + 1, cardsIn(mat));
        assertEquals(1, count(mat, Card.TROJAN_HORSE));
        assertEquals(0, count(mat, Card.WORM));
    }

    @Test
    void bothOptionsCanBeOnTogether() {
        PlayerMat mat = new PlayerMat(true, true);
        assertEquals(DEFAULT_DECK_SIZE + 2, cardsIn(mat));
        assertEquals(1, count(mat, Card.TROJAN_HORSE));
        assertEquals(1, count(mat, Card.WORM));
    }

    @Test
    void sessionBuildsDecksFromTheOption() {
        GameSession session = new GameSession(new GameMap(3, 3, List.of()));
        session.addPlayer("with", new Position(0, 0), Direction.EAST, false, true);
        session.addPlayer("without", new Position(1, 1), Direction.EAST, true, false);
        assertEquals(1, count(session.getPlayerMat("with"), Card.TROJAN_HORSE));
        assertEquals(0, count(session.getPlayerMat("without"), Card.TROJAN_HORSE));
    }

    @Test
    void trojanHorseIsADamageCardWithItsOwnType() {
        assertTrue(Card.TROJAN_HORSE.isDamage());
        assertEquals(CardType.TROJAN_HORSE, Card.TROJAN_HORSE.type());
        assertEquals(Card.TROJAN_HORSE, Card.of(CardType.TROJAN_HORSE));
    }

    @Test
    void unplayedTrojanHorseIsDiscardedLikeSpam() {
        PlayerMat mat = new PlayerMat(nine(Card.TROJAN_HORSE, Card.SPAM));
        mat.drawCards(9);
        mat.discardRemainingHand(List.of(Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        mat.prepareForNextRound();
        assertEquals(1, count(mat, Card.TROJAN_HORSE));
        assertEquals(9, cardsIn(mat));
    }

    @Test
    void activatedTrojanHorseGivesTwoSpamIsRemovedAndTheTopCardIsPlayed() {
        PlayerMat mat = matWithTrojanHorseInRegister1(List.of(Card.MOVE_2, Card.MOVE_3), List.of());

        PlayerMat.DamageReplacement result = mat.activateTrojanHorse(1);

        assertEquals(Card.MOVE_2, result.played());
        assertEquals(2, result.spamTaken());
        assertEquals(1, result.damageCardsRemoved());
        assertEquals(2, count(mat, Card.SPAM)); // both in the discard pile
        assertEquals(2, mat.getDiscardPileSize());
        mat.prepareForNextRound();
        assertEquals(0, count(mat, Card.TROJAN_HORSE)); // removed from the deck, never discarded
        assertEquals(1, mat.getDrawPileSize()); // only the replacement left the deck
    }

    @Test
    void emptyDeckIsRebuiltFromTheDiscardPileIncludingTheNewSpam() {
        PlayerMat mat = matWithTrojanHorseInRegister1(List.of(), List.of(Card.MOVE_2));

        PlayerMat.DamageReplacement result = mat.activateTrojanHorse(1);

        // The deck was made from MOVE_2 and the two new SPAM; any SPAM on top are removed until MOVE_2 is played.
        assertEquals(Card.MOVE_2, result.played());
        assertEquals(2, result.spamTaken());
        assertTrue(result.damageCardsRemoved() >= 1 && result.damageCardsRemoved() <= 3);
    }

    @Test
    void replacementDamageCardsAreHandledTheSameWay() {
        // The replacement is a Trojan Horse (2 more SPAM), then a SPAM, then a card that is not damage.
        PlayerMat mat = matWithTrojanHorseInRegister1(List.of(Card.TROJAN_HORSE, Card.SPAM, Card.MOVE_2), List.of());

        PlayerMat.DamageReplacement result = mat.activateTrojanHorse(1);

        assertEquals(Card.MOVE_2, result.played());
        assertEquals(4, result.spamTaken());
        assertEquals(4, count(mat, Card.SPAM));
        assertEquals(3, result.damageCardsRemoved()); // the programmed Trojan Horse, the replacement one and the SPAM
        mat.prepareForNextRound();
        assertEquals(0, count(mat, Card.TROJAN_HORSE));
    }

    @Test
    void wormDrawnAsReplacementIsReturnedForTheCallerToReboot() {
        PlayerMat mat = matWithTrojanHorseInRegister1(List.of(Card.WORM, Card.MOVE_2), List.of());

        PlayerMat.DamageReplacement result = mat.activateTrojanHorse(1);

        assertEquals(Card.WORM, result.played());
        assertEquals(2, result.spamTaken());
        mat.prepareForNextRound();
        assertEquals(0, count(mat, Card.WORM));
        assertEquals(1, mat.getDrawPileSize());
    }

    @Test
    void spamReplacedByATrojanHorseTakesTwoSpamToo() {
        PlayerMat mat = PlayerMat.restore(List.of(Card.TROJAN_HORSE, Card.MOVE_3), List.of(), List.of(),
                List.of(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1), true);

        PlayerMat.DamageReplacement result = mat.activateDamageCard(1);

        assertEquals(Card.MOVE_3, result.played());
        assertEquals(2, result.spamTaken());
        assertEquals(2, result.damageCardsRemoved());
    }

    @Test
    void playTopCardRemovesNoCardFromTheRegisters() {
        PlayerMat mat = PlayerMat.restore(List.of(Card.SPAM, Card.MOVE_3), List.of(), List.of(),
                List.of(Card.MOVE_1, Card.AGAIN, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1), true);

        PlayerMat.DamageReplacement result = mat.playTopCard();

        assertEquals(Card.MOVE_3, result.played());
        assertEquals(1, result.damageCardsRemoved()); // the SPAM on top
        mat.prepareForNextRound();
        assertFalse(mat.getDiscardPile().isEmpty());
        assertEquals(6, mat.getDiscardPileSize()); // five registers, plus the played card: all discarded, the SPAM is gone
    }
}
