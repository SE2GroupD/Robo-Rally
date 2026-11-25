package com.groupd.roborally.game.model;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BooleanSupplier;

/**
 * One activation phase that can stop for a player's decision (a Weasel or Sandbox Routine, or the
 * facing of a rebooted robot), then carry on where it left off. Robots take their turns in the game's
 * priority order (according to antenna). MovementResolver drives it; this class only remembers how far it got.
 */
public class RoundResolution {

    public static final int REGISTER_COUNT = 5;

    private static final ActivationStep[] STEPS = ActivationStep.values();

    /** What each interactive card can become, in the order the card lists them. */
    public static final Map<Card, List<Card>> CHOICES = Map.of(
            Card.WEASEL_ROUTINE, List.of(Card.TURN_LEFT, Card.TURN_RIGHT, Card.U_TURN),
            Card.SANDBOX_ROUTINE, List.of(Card.MOVE_1, Card.MOVE_2, Card.MOVE_3, Card.BACK_UP,
                    Card.TURN_LEFT, Card.TURN_RIGHT, Card.U_TURN));

    /**
     * What happened to robots during one step; read once per step with {@link #drainStepEvents()}. {@code rebooted}
     * maps each robot that rebooted to the space it fell into, or to null if it rebooted without falling (a Worm).
     */
    public record StepEvents(Map<Robot, Integer> damage, Map<Robot, Position> rebooted, List<LaserBeam> beams) {}

    private final Map<Robot, List<Card>> programmed;
    private final Map<Robot, Card> lastEffective = new HashMap<>(); // for AGAIN
    private final Map<Robot, Card> choices = new HashMap<>(); // for the upcoming register
    private final Map<Robot, Card> replacements = new HashMap<>(); // card played instead of a damage card, this register
    private final Set<Robot> damageCardsResolved = new HashSet<>(); // robots whose damage card this register has activated
    private final Set<Robot> deckCardInstead = new HashSet<>(); // robots whose Again this register plays the top card of the deck
    private final Set<Robot> trojanHorseThisRegister = new HashSet<>(); // robots whose Trojan Horse activated in this register
    private final Set<Robot> trojanHorseLastRegister = new HashSet<>(); // robots whose Trojan Horse activated in the previous register
    private final Set<Robot> rebootedThisRound = new HashSet<>();
    private final Set<Robot> awaitingRebootDirection = new LinkedHashSet<>();
    private final Map<Robot, Integer> damageInStep = new LinkedHashMap<>();
    private final Map<Robot, Position> rebootedInStep = new LinkedHashMap<>(); // robot -> the space it fell into (null for a Worm)
    private final List<LaserBeam> beamsInStep = new ArrayList<>();
    // One public snapshot per opened register, indexed from zero like the program.
    private final List<Map<String, CardType>> revealedRegisters = new ArrayList<>();

    public void revealCurrentRegister() {
        if (revealedRegisters.size() >= nextRegister) return;
        Map<String, CardType> cards = new LinkedHashMap<>();
        for (Robot robot : programmed.keySet()) {
            Card card = getCardAt(robot, nextRegister);
            if (card != null && !hasRebooted(robot)) cards.put(robot.getPlayerId(), card.type());
        }
        revealedRegisters.add(Map.copyOf(cards));
    }

    public List<Map<String, CardType>> getRevealedRegisters() {
        return List.copyOf(revealedRegisters);
    }

    private int nextRegister = 1;
    private int nextRobot; // index into programmed of whose card plays next in nextRegister
    private ActivationStep nextStep = ActivationStep.CARD;
    private boolean finished;

    public RoundResolution(Map<Robot, List<Card>> programmed) {
        this.programmed = new LinkedHashMap<>(programmed);
    }

    public Map<Robot, List<Card>> getProgrammed() { return programmed; }
    public int getNextRegister() { return nextRegister; }
    public ActivationStep getNextStep() { return nextStep; }

    /** Every register has been activated (a player may still have to choose the facing of a rebooted robot). */
    public boolean isActivationComplete() { return finished; }

    /** The round is over: all registers are done and nobody is left to answer. */
    public boolean isFinished() { return finished && awaitingRebootDirection.isEmpty(); }

    /**
     * The robots whose players the round is waiting on: first the robot whose turn it is, if its card
     * needs a choice (never more than one, turns go one at a time), then every robot that rebooted
     * and has no facing yet.
     */
    public List<Robot> getPlayersAwaitingChoice() {
        List<Robot> waiting = new ArrayList<>();
        Robot robot = getCurrentRobot();
        if (robot != null && isAwaitingCardChoice(robot)) waiting.add(robot);
        for (Robot rebooted : awaitingRebootDirection) {
            if (!waiting.contains(rebooted)) waiting.add(rebooted);
        }
        return waiting;
    }

    private boolean isAwaitingCardChoice(Robot robot) {
        if (robot != getCurrentRobot() || rebootedThisRound.contains(robot)) return false;
        Card card = getCardAwaitingChoice(robot);
        return card != null && CHOICES.containsKey(card) && !choices.containsKey(robot);
    }

    /** True when {@code robot}'s player must pick what their Weasel or Sandbox Routine becomes. */
    public boolean isWaitingForCardChoice(Robot robot) {
        return isAwaitingCardChoice(robot);
    }

    public boolean hasPendingRebootChoice() { return !awaitingRebootDirection.isEmpty(); }

    public boolean isWaitingForRebootDirection(Robot robot) { return awaitingRebootDirection.contains(robot); }

    public void choose(Robot robot, Card choice) {
        if (!isAwaitingCardChoice(robot)) {
            throw new IllegalStateException("There is no choice to make right now.");
        }
        Card card = getCardAwaitingChoice(robot);
        if (choice == null || !CHOICES.get(card).contains(choice)) {
            throw new IllegalArgumentException(card.type() + " can only become one of " + Card.typesOf(CHOICES.get(card)) + ".");
        }
        choices.put(robot, choice);
    }

    /** The rebooted robot's player picks which way it faces; the round carries on once nobody is left choosing. */
    public void chooseRebootDirection(Robot robot, Direction direction) {
        if (!awaitingRebootDirection.contains(robot)) {
            throw new IllegalStateException("There is no choice to make right now.");
        }
        if (direction == null) {
            throw new IllegalArgumentException("A direction is required.");
        }
        robot.faceTowards(direction);
        awaitingRebootDirection.remove(robot);
    }

    /** The interactive card a waiting robot has in the register being played (the replacement if it played a damage card). */
    public Card getCardAwaitingChoice(Robot robot) {
        return getActiveCard(robot);
    }

    /** The card that decides what {@code robot} does this register: its programmed card, or what replaced a damage card. */
    public Card getActiveCard(Robot robot) {
        Card card = getCardAt(robot, nextRegister);
        return card != null && isReplaced(robot, card) ? replacements.get(robot) : card;
    }

    /** A player left: their robot stops taking part (and stops being waited for). */
    public void removeRobot(Robot robot) {
        int index = List.copyOf(programmed.keySet()).indexOf(robot);
        if (index >= 0 && index < nextRobot) nextRobot--; // keep pointing at the same next robot
        programmed.remove(robot);
        choices.remove(robot);
        replacements.remove(robot);
        damageCardsResolved.remove(robot);
        deckCardInstead.remove(robot);
        trojanHorseThisRegister.remove(robot);
        trojanHorseLastRegister.remove(robot);
        rebootedThisRound.remove(robot);
        awaitingRebootDirection.remove(robot);
        damageInStep.remove(robot);
        rebootedInStep.remove(robot);
    }

    // True before anyone has played a card in the current register.
    public boolean isAtRegisterStart() {
        return nextRobot == 0;
    }

    //Checks for robot order validity and assigns played cards to the robots in the new order.
    public void setTurnOrder(List<Robot> order) {
        //In the middle of a register?
        if (!isAtRegisterStart()) {
            throw new IllegalStateException("Turn order can only change between registers.");
        }
        //Missing, duplicate, random robots?
        if (order.size() != programmed.size() || !Set.copyOf(order).equals(programmed.keySet())) {
            throw new IllegalArgumentException("The new order must contain exactly the robots in this round.");
        }

        //Taking antenna ordered robots and rebuilding the map with their cards
        Map<Robot, List<Card>> reordered = new LinkedHashMap<>();
        for (Robot robot : order) {
            reordered.put(robot, programmed.get(robot));
        }
        programmed.clear();
        programmed.putAll(reordered);
    }

    /** Whose card plays next in the current register; null once everyone has played. */
    public Robot getCurrentRobot() {
        if (finished || nextRobot >= programmed.size()) return null;
        return List.copyOf(programmed.keySet()).get(nextRobot);
    }

    public void finishRobotTurn() {
        nextRobot++;
    }

    public Card getCardAt(Robot robot, int registerNumber) {
        List<Card> registers = programmed.get(robot);
        return registerNumber > registers.size() ? null : registers.get(registerNumber - 1);
    }

    /** The card a robot actually performs; null means it does nothing this register. */
    public Card getEffectiveCard(Robot robot, Card card) {
        Card source = isReplaced(robot, card) ? replacements.get(robot) : card;
        Card effective = switch (source) {
            case null -> null;
            case Worm worm -> null; // a Worm reboots its robot instead of acting
            case Again again -> lastEffective.get(robot); // with nothing to repeat it does nothing
            case SpecialProgrammingCard special -> choices.get(robot);
            default -> source;
        };
        if (effective != null) lastEffective.put(robot, effective);
        return effective;
    }

    // damage cards

    /** A damage card, or an Again that plays the top card of the deck, is played as whatever replaced it. */
    private boolean isReplaced(Robot robot, Card card) {
        return card.isDamage() || deckCardInstead.contains(robot);
    }

    /** The robot's Trojan Horse activates in the register being played. */
    public void markTrojanHorse(Robot robot) {
        trojanHorseThisRegister.add(robot);
    }

    /**
     * True if the card in the previous register of {@code robot} was a Trojan Horse. An Again then does not repeat
     * anything: it plays the top card of the deck instead.
     */
    public boolean followsTrojanHorse(Robot robot) {
        return trojanHorseLastRegister.contains(robot);
    }

    /** The robot's Again in the register being played plays the card that is set with {@link #setReplacement}. */
    public void markDeckCardInstead(Robot robot) {
        deckCardInstead.add(robot);
    }

    /** True once the damage card in the current register has activated (and been replaced, if the deck had a card). */
    public boolean hasResolvedDamageCard(Robot robot) {
        return damageCardsResolved.contains(robot);
    }

    /** Records the card played in place of a damage card (or of an Again after a Trojan Horse); null if the player had no card left to play. */
    public void setReplacement(Robot robot, Card replacement) {
        damageCardsResolved.add(robot);
        if (replacement == null) {
            replacements.remove(robot);
        } else {
            replacements.put(robot, replacement);
        }
    }

    /** The card played in place of the robot's damage card in the register being played, or null. */
    public Card getReplacement(Robot robot) {
        return replacements.get(robot);
    }

    // rebooting and damage

    public boolean hasRebooted(Robot robot) {
        return rebootedThisRound.contains(robot);
    }

    /**
     * The first register of this round whose card has not activated for {@code robot}: its current
     * register if its turn has not come yet, otherwise the next one.
     */
    public int getFirstUnactivatedRegister(Robot robot) {
        int index = List.copyOf(programmed.keySet()).indexOf(robot);
        boolean cardStillToCome = nextStep == ActivationStep.CARD && index > nextRobot;
        return cardStillToCome ? nextRegister : nextRegister + 1;
    }

    /**
     * The robot reboots: it takes no more turns this round. Its player must choose its facing, unless the reboot
     * token fixes it ({@code choosesFacing} false). {@code fellInto} is null if the robot did not fall.
     */
    public void markRebooted(Robot robot, Position fellInto, boolean choosesFacing) {
        rebootedThisRound.add(robot);
        if (choosesFacing) awaitingRebootDirection.add(robot);
        rebootedInStep.put(robot, fellInto);
    }

    public void recordDamage(Robot robot, int count) {
        damageInStep.merge(robot, count, Integer::sum);
    }

    public void recordBeam(LaserBeam beam) {
        beamsInStep.add(beam);
    }

    /** Damage, reboots and laser beams since the last call, so each step is reported with what happened in it. */
    public StepEvents drainStepEvents() {
        StepEvents events = new StepEvents(new LinkedHashMap<>(damageInStep), new LinkedHashMap<>(rebootedInStep), List.copyOf(beamsInStep));
        damageInStep.clear();
        rebootedInStep.clear();
        beamsInStep.clear();
        return events;
    }

    // steps

    /**
     * The current step is done. After the last step of a register the register finishes; whether the
     * round goes on is only asked then.
     */
    public void completeStep(BooleanSupplier keepGoing) {
        int next = nextStep.ordinal() + 1;
        if (next < STEPS.length) {
            nextStep = STEPS[next];
        } else {
            finishRegister(keepGoing.getAsBoolean());
        }
    }

    public void finishRegister(boolean keepGoing) {
        choices.clear();
        replacements.clear();
        damageCardsResolved.clear();
        deckCardInstead.clear();
        trojanHorseLastRegister.clear();
        trojanHorseLastRegister.addAll(trojanHorseThisRegister);
        trojanHorseThisRegister.clear();
        nextRobot = 0;
        nextStep = ActivationStep.CARD;
        nextRegister++;
        finished = !keepGoing || nextRegister > REGISTER_COUNT;
    }
}
