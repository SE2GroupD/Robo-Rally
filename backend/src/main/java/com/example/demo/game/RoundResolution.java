package com.example.demo.game;

import com.example.demo.model.CardType;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * One activation phase that can stop at a robot's turn while its player makes
 * an interactive choice (Weasel Routine), then carry on where it left off.
 * Robots take their turns in the game's priority order (the order of the map
 * passed in). MovementResolver drives it; this class only remembers how far it got.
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
    private int nextRobot; // index into programmed of whose card plays next in nextRegister
    private boolean finished;

    public RoundResolution(Map<Robot, List<CardType>> programmed) {
        this.programmed = new LinkedHashMap<>(programmed);
    }

    public Map<Robot, List<CardType>> getProgrammed() { return programmed; }
    public int getNextRegister() { return nextRegister; }
    public boolean isFinished() { return finished; }

    /**
     * The robot whose turn it is, if its card needs a choice its player hasn't
     * made yet. Turns go one at a time, so this is never more than one robot.
     */
    public List<Robot> waitingFor() {
        Robot robot = currentRobot();
        if (robot == null || cardAt(robot, nextRegister) != CardType.WEASEL_ROUTINE || choices.containsKey(robot)) {
            return List.of();
        }
        return List.of(robot);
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
        int index = List.copyOf(programmed.keySet()).indexOf(robot);
        if (index >= 0 && index < nextRobot) nextRobot--; // keep pointing at the same next robot
        programmed.remove(robot);
        choices.remove(robot);
    }

    /** Whose card plays next in the current register; null once everyone has played. */
    Robot currentRobot() {
        if (finished || nextRobot >= programmed.size()) return null;
        return List.copyOf(programmed.keySet()).get(nextRobot);
    }

    void robotDone() {
        nextRobot++;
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
        nextRobot = 0;
        nextRegister++;
        finished = !keepGoing || nextRegister > REGISTER_COUNT;
    }
}
