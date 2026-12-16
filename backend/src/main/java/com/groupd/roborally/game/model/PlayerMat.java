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

    /**
     * What a damage card in a register turned into when it activated: the card played in its place (null if no cards
     * were left; a Worm is returned for the caller to reboot with), the damage cards removed from the deck, and the
     * SPAM cards the player took on the way (Trojan Horse), which are already in the discard pile.
     */
    public record DamageReplacement(Card played, int damageCardsRemoved, int spamTaken) {
        public DamageReplacement(Card played, int damageCardsRemoved) {
            this(played, damageCardsRemoved, 0);
        }
    }

    private final List<Card> drawPile;
    private final List<Card> discardPile;
    private final List<Card> currentHand;
    private boolean lockedIn;
    /** The round has finished on the server, but the player's client is still showing its activation. */
    private boolean watchingActivation;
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
        this(false);
    }

    /** A mat with the 20 standard cards, plus one Worm if {@code wormInDeck} (the room's "Worm card in starting decks" option). */
    public PlayerMat(boolean wormInDeck) {
        this(wormInDeck, false);
    }

    /** A mat with the standard cards, plus one Worm and/or one Trojan Horse if the room's options are on. */
    public PlayerMat(boolean wormInDeck, boolean trojanHorseInDeck) {
        this.drawPile = new ArrayList<>();
        this.discardPile = new ArrayList<>();
        this.currentHand = new ArrayList<>();
        this.lockedRegisters = new ArrayList<>();
        this.lockedIn = false;
        initializeStandardDeck(wormInDeck, trojanHorseInDeck);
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

    private void initializeStandardDeck(boolean wormInDeck, boolean trojanHorseInDeck) {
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
        if (wormInDeck) {
            addCards(Card.WORM, 1);
        }
        if (trojanHorseInDeck) {
            addCards(Card.TROJAN_HORSE, 1);
        }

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
        return drawPile.isEmpty() ? null : drawPile.removeFirst();
    }

    /** Draws the card for an empty register. An Again drawn for the first register stays on top of the deck for the next one. */
    private Card drawForRegister(int registerIndex) {
        List<Card> skipped = new ArrayList<>();
        Card card = drawTopCard();
        while (registerIndex == 0 && card instanceof Again) {
            skipped.add(card);
            card = drawTopCard();
        }
        putOnTopOfDrawPile(skipped);
        return card != null ? card : drawTopCard();
    }

    /** Again repeats the previous register, so the first register has nothing for it to repeat. */
    public static void validateFirstRegister(List<Card> registers) {
        if (registers.getFirst() instanceof Again) {
            throw new IllegalArgumentException("Again cannot be programmed in the first register.");
        }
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

    /** Locks a partial program at timeout, drawing empty registers from the deck in order. */
    public List<Card> completeProgramAtTimeout(List<Card> registers) {
        if (lockedIn || registers.size() != REGISTER_COUNT) {
            throw new IllegalArgumentException("An unlocked five-register program is required.");
        }
        List<Card> unplayed = new ArrayList<>(currentHand);
        int empty = 0;
        for (Card card : registers) {
            if (card == null) {
                empty++;
            } else if (!unplayed.remove(card)) {
                throw new IllegalArgumentException("Selected card is not in the player's hand.");
            }
        }
        if (drawPile.size() + discardPile.size() + unplayed.size() < empty) {
            throw new IllegalStateException("Not enough cards to complete the program.");
        }
        discardPile.addAll(unplayed);
        currentHand.clear();
        List<Card> completed = new ArrayList<>(registers);
        for (int i = 0; i < completed.size(); i++) {
            if (completed.get(i) == null) completed.set(i, drawForRegister(i));
        }
        lockedRegisters = new ArrayList<>(completed);
        java.util.Arrays.fill(settledRegisters, false);
        replacementsPlayed.clear();
        lockedIn = true;
        return List.copyOf(completed);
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
     * A SPAM in register {@code registerNumber} activates: it is removed from the deck and the top card of the
     * draw pile is played instead, see {@link #playTopCard()} for what happens when that card is a damage card too.
     */
    public DamageReplacement activateDamageCard(int registerNumber) {
        settledRegisters[registerNumber - 1] = true; // removed from the deck: never discarded
        return playReplacement(1, 0);
    }

    /**
     * A Trojan Horse in register {@code registerNumber} activates: its player takes
     * {@value TrojanHorse#SPAM_DAMAGE} SPAM cards into the discard pile, it is removed from the deck, and the top card
     * of the draw pile is played instead. The SPAM goes to the discard pile first, so if the draw pile is empty the
     * new deck is made from the discard pile including those cards.
     */
    public DamageReplacement activateTrojanHorse(int registerNumber) {
        settledRegisters[registerNumber - 1] = true; // removed from the deck: never discarded
        takeDamage(Card.SPAM, TrojanHorse.SPAM_DAMAGE);
        return playReplacement(1, TrojanHorse.SPAM_DAMAGE);
    }

    /**
     * Plays the top card of the draw pile (the discard pile is shuffled in if the draw pile is empty) without
     * removing a card from the deck: an Again that follows a Trojan Horse does this instead of repeating it.
     * A damage card drawn here is handled the same way, until a card that is not damage is played: a SPAM is removed
     * and the next card is drawn, a Trojan Horse also gives its player 2 SPAM first, and a Worm is removed and
     * returned as the card played, its effect (a reboot) being the caller's to apply. If no cards are left nothing is
     * played. The card played is discarded with the round's other cards, except a Worm, which is gone from the deck.
     */
    public DamageReplacement playTopCard() {
        return playReplacement(0, 0);
    }

    private DamageReplacement playReplacement(int removed, int spamTaken) {
        Card next = drawTopCard();
        while (next instanceof Spam || next instanceof TrojanHorse) {
            removed++;
            if (next instanceof TrojanHorse) {
                takeDamage(Card.SPAM, TrojanHorse.SPAM_DAMAGE);
                spamTaken += TrojanHorse.SPAM_DAMAGE;
            }
            next = drawTopCard();
        }
        if (next instanceof Worm) {
            removed++;
            return new DamageReplacement(next, removed, spamTaken);
        }
        if (next != null)
            replacementsPlayed.add(next);
        return new DamageReplacement(next, removed, spamTaken);
    }

    /**
     * The Worm in register {@code registerNumber} activates: it is removed from the deck (never discarded)
     * and nothing replaces it. The caller reboots the robot.
     */
    public void activateWorm(int registerNumber) {
        settledRegisters[registerNumber - 1] = true;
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
        watchingActivation = true;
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

    public boolean isWatchingActivation() {
        return watchingActivation;
    }

    public void finishWatchingActivation() {
        watchingActivation = false;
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
