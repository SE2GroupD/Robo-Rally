package com.groupd.roborally.game.model;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * One player's mat (PlayerMat in domainModel.md): hand, draw pile, discard pile
 * and the five
 * registers. Damage cards enter the discard pile and are shuffled into the draw
 * pile with it.
 */
public class PlayerMat {

    public static final int REGISTER_COUNT = 5;

    /** What a damage card in a register turned into when it activated. */
    public record DamageReplacement(Card played, int damageCardsRemoved) {
    }

    private final List<Card> drawPile;
    private final List<Card> discardPile;
    private final List<Card> currentHand;
    private boolean lockedIn;
    private List<Card> lockedRegisters;
    /**
     * Registers whose card already left the mat this round (discarded early, or a
     * damage card that was removed).
     */
    private final boolean[] settledRegisters = new boolean[REGISTER_COUNT];
    /**
     * Cards played in place of damage cards this round; they are discarded when the
     * round ends.
     */
    private final List<Card> replacementsPlayed = new ArrayList<>();

    public PlayerMat() {
        this.drawPile = new ArrayList<>();
        this.discardPile = new ArrayList<>();
        this.currentHand = new ArrayList<>();
        this.lockedRegisters = new ArrayList<>();
        this.lockedIn = false;
        initializeStandardDeck();
    }

    /**
     * A mat whose draw pile holds exactly these cards (first on top) and has
     * nothing else: for rule tests.
     */
    public PlayerMat(List<Card> drawPile) {
        this.drawPile = new ArrayList<>(drawPile);
        this.discardPile = new ArrayList<>();
        this.currentHand = new ArrayList<>();
        this.lockedRegisters = new ArrayList<>();
        this.lockedIn = false;
    }

    private void initializeStandardDeck() {
        addCards(Card.MOVE_1, 4);
        addCards(Card.MOVE_2, 3);
        addCards(Card.MOVE_3, 2);
        addCards(Card.BACK_UP, 2);
        addCards(Card.TURN_LEFT, 3);
        addCards(Card.TURN_RIGHT, 3);
        addCards(Card.U_TURN, 1);
        addCards(Card.POWER_UP, 1);
        addCards(Card.AGAIN, 1);
        addCards(Card.WEASEL_ROUTINE, 1);
        addCards(Card.SANDBOX_ROUTINE, 1);

        Collections.shuffle(this.drawPile);
    }

    private void addCards(Card card, int count) {
        for (int i = 0; i < count; i++) {
            drawPile.add(card);
        }
    }

    public List<Card> drawCards(int amount) {
        currentHand.clear();
        lockedRegisters.clear();
        lockedIn = false;

        for (int i = 0; i < amount; i++) {
            Card card = drawTopCard();
            if (card == null)
                break;
            currentHand.add(card);
        }
        return new ArrayList<>(currentHand);
    }

    /**
     * Takes the top card of the draw pile, shuffling the discard pile in first if
     * it ran out. Null if no cards are left.
     */
    private Card drawTopCard() {
        if (drawPile.isEmpty()) {
            reshuffleDiscardIntoDraw();
        }
        return drawPile.isEmpty() ? null : drawPile.remove(0);
    }

    public void discardRemainingHand(List<Card> playedCards) {
        // 1. Create a temporary working copy to validate against
        List<Card> remainingToDiscard = new ArrayList<>(currentHand);

        // 2. Validate every submitted card
        for (Card playedCard : playedCards) {
            // .remove(Object) returns false if the item was not in the list
            boolean wasInHand = remainingToDiscard.remove(playedCard);

            if (!wasInHand) {
                // If a card is missing, reject the entire submission immediately.
                // No state changes (like lockedRegisters or discardPile) occur.
                throw new IllegalArgumentException("Invalid submission: Card " + playedCard.type()
                        + " is not in the hand or was submitted too many times.");
            }
        }

        // 3. The submission is valid. Commit state changes. Unplayed damage cards are
        // discarded like every other card, so they stay in the deck.
        this.lockedRegisters = new ArrayList<>(playedCards);
        java.util.Arrays.fill(settledRegisters, false);
        replacementsPlayed.clear();
        discardPile.addAll(remainingToDiscard);
        currentHand.clear();
        lockedIn = true;
    }

    private void reshuffleDiscardIntoDraw() {
        drawPile.addAll(discardPile);
        discardPile.clear();
        Collections.shuffle(drawPile);
    }

    /** Puts cards on top of the draw pile, the first of them on top. */
    public void putOnTopOfDrawPile(List<Card> cards) {
        drawPile.addAll(0, cards);
    }

    /**
     * Damage: the new cards go to the discard pile and reach the hand after the
     * next reshuffle.
     */
    public void takeDamage(DamageCard card, int count) {
        for (int i = 0; i < count; i++) {
            discardPile.add(card);
        }
    }

    /**
     * A damage card in register {@code registerNumber} activates: it is removed
     * from the deck, and
     * the top card of the draw pile is played instead. A replacement that is itself
     * a damage card is
     * removed the same way, until a card that is not damage is played. If no cards
     * are left nothing is played.
     */
    public DamageReplacement activateDamageCard(int registerNumber) {
        settledRegisters[registerNumber - 1] = true; // removed from the deck: never discarded
        int removed = 1;
        Card next = drawTopCard();
        while (next != null && next.isDamage()) {
            removed++;
            next = drawTopCard();
        }
        if (next != null)
            replacementsPlayed.add(next);
        return new DamageReplacement(next, removed);
    }

    /**
     * Reboot: the cards in registers {@code firstRegister}..5 that have not
     * activated yet are discarded now.
     */
    public void discardRegistersFrom(int firstRegister) {
        for (int index = Math.max(firstRegister, 1) - 1; index < lockedRegisters.size(); index++) {
            if (settledRegisters[index])
                continue;
            discardPile.add(lockedRegisters.get(index));
            settledRegisters[index] = true;
        }
    }

    public void prepareForNextRound() {
        discardRegistersFrom(1);
        discardPile.addAll(replacementsPlayed);
        replacementsPlayed.clear();
        lockedRegisters.clear();
        java.util.Arrays.fill(settledRegisters, false);
        lockedIn = false;
    }

    // Getters
    public List<Card> getCurrentHand() {
        return currentHand;
    }

    public int getDrawPileSize() {
        return drawPile.size();
    }

    public int getDiscardPileSize() {
        return discardPile.size();
    }

    public List<Card> getDiscardPile() {
        return Collections.unmodifiableList(discardPile);
    }

    public List<Card> getDrawPile() {
        return Collections.unmodifiableList(drawPile);
    }

    /**
     * The cards as programmed, also after some were discarded or replaced during
     * activation.
     */
    public List<Card> getLockedRegisters() {
        return lockedRegisters;
    }

    public boolean isLockedIn() {
        return lockedIn;
    }

    private PlayerMat(
            List<Card> drawPile,
            List<Card> discardPile,
            List<Card> currentHand,
            List<Card> lockedRegisters,
            boolean lockedIn) {
        this.drawPile = new ArrayList<>(drawPile);
        this.discardPile = new ArrayList<>(discardPile);
        this.currentHand = new ArrayList<>(currentHand);
        this.lockedRegisters = new ArrayList<>(lockedRegisters);
        this.lockedIn = lockedIn;
    }

    public static PlayerMat restore(
            List<Card> drawPile,
            List<Card> discardPile,
            List<Card> currentHand,
            List<Card> lockedRegisters,
            boolean lockedIn) {
        return new PlayerMat(drawPile, discardPile, currentHand, lockedRegisters, lockedIn);
    }
}
