package com.example.demo.service.engine;

import com.example.demo.model.CardType;
import com.example.demo.model.GameBoard;
import com.example.demo.model.Position;
import com.example.demo.model.Robot;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Scratch state for resolving one round; created per round, never shared. */
public final class RoundContext {

    private final GameBoard board;
    private final Map<Robot, List<CardType>> programmed;
    private final List<Robot> robots;
    private final Map<Robot, CardType> lastEffective = new HashMap<>(); // for AGAIN
    private Map<Robot, CardType> playedThisPhase = new LinkedHashMap<>();
    private int registerNumber;

    public RoundContext(GameBoard board, Map<Robot, List<CardType>> programmed) {
        this.board = board;
        this.programmed = programmed;
        this.robots = List.copyOf(programmed.keySet());
    }

    public GameBoard board() { return board; }
    public List<Robot> robots() { return robots; }
    public Map<Robot, List<CardType>> programmed() { return programmed; }
    public int registerNumber() { return registerNumber; }

    /** Called by MovementResolver before each register. */
    public void startRegister(int registerNumber) { this.registerNumber = registerNumber; }

    public CardType lastEffective(Robot robot) { return lastEffective.get(robot); }
    public void rememberEffective(Robot robot, CardType card) { lastEffective.put(robot, card); }

    /** The card phase reports the card as programmed (AGAIN stays AGAIN). */
    public void recordPlayed(Robot robot, CardType card) { playedThisPhase.put(robot, card); }

    /** Returns and clears what the last phase recorded. Empty for non-card phases. */
    public Map<Robot, CardType> drainPlayed() {
        Map<Robot, CardType> drained = playedThisPhase;
        playedThisPhase = new LinkedHashMap<>();
        return drained;
    }

    public Robot robotAt(Position position, Robot except) {
        for (Robot other : robots) {
            if (other != except && other.getPosition().equals(position)) return other;
        }
        return null;
    }
}
