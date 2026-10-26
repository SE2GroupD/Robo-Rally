package com.example.demo.game;

import com.example.demo.model.CardType;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * One activation phase that can stop before a register while players make an
 * interactive choice (Weasel Routine), then carry on where it left off.
 * MovementResolver drives it; this class only remembers how far it got.
 */
public class RoundResolution {

    public static final int REGISTER_COUNT = 5;

    /** What a Weasel Routine can become, in the order the card lists them. */
    public static final List<CardType> WEASEL_OPTIONS =
            List.of(CardType.TURN_LEFT, CardType.TURN_RIGHT, CardType.U_TURN);

    /** Picked for a player who doesn't choose in time (hook for the US54 timer). */
    public static final CardType WEASEL_DEFAULT = CardType.TURN_LEFT;

    private final Map<Robot, List<CardType>> programmed;
    private final Map<Robot, CardType> lastEffective = new HashMap<>(); // for AGAIN
    private final Map<Robot, CardType> choices = new HashMap<>(); // for the upcoming register
    private int nextRegister = 1;
    private boolean finished;

    public RoundResolution(Map<Robot, List<CardType>> programmed) {
        this.programmed = new LinkedHashMap<>(programmed);
    }

    public Map<Robot, List<CardType>> getProgrammed() { return programmed; }
    public int getNextRegister() { return nextRegister; }
    public boolean isFinished() { return finished; }

    /** Robots whose card in the upcoming register needs a choice they haven't made yet. */
    public List<Robot> waitingFor() {
        if (finished) return List.of();
        return programmed.keySet().stream()
                .filter(robot -> cardAt(robot, nextRegister) == CardType.WEASEL_ROUTINE)
                .filter(robot -> !choices.containsKey(robot))
                .toList();
    }

    public void choose(Robot robot, CardType choice) {
        if (!waitingFor().contains(robot)) {
            throw new IllegalStateException("There is no choice to make right now.");
        }
        if (choice == null || !WEASEL_OPTIONS.contains(choice)) {
            throw new IllegalArgumentException("Weasel Routine can only turn left, turn right or U-turn.");
        }
        choices.put(robot, choice);
    }

    /** Makes the default choice for everyone still deciding. */
    public void chooseDefaults() {
        waitingFor().forEach(robot -> choices.put(robot, WEASEL_DEFAULT));
    }

    /** A player left: their robot stops taking part (and stops being waited for). */
    public void removeRobot(Robot robot) {
        programmed.remove(robot);
        choices.remove(robot);
    }

    CardType cardAt(Robot robot, int registerNumber) {
        List<CardType> registers = programmed.get(robot);
        return registerNumber > registers.size() ? null : registers.get(registerNumber - 1);
    }

    /** The card a robot actually performs; null means it does nothing this register. */
    CardType effectiveCard(Robot robot, CardType card) {
        CardType effective = switch (card) {
            case AGAIN -> lastEffective.get(robot); // with nothing to repeat it does nothing
            case WEASEL_ROUTINE -> choices.get(robot);
            default -> card;
        };
        if (effective != null) lastEffective.put(robot, effective);
        return effective;
    }

    void registerDone(boolean keepGoing) {
        choices.clear();
        nextRegister++;
        finished = !keepGoing || nextRegister > REGISTER_COUNT;
    }
}
