package com.example.demo.game;

import com.example.demo.dto.TurnResolutionDto;
import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.Position;

import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

/**
 * Live state of one started room: board, robots, each player's deck, the
 * registers submitted this round, and the last round's replay.
 * NOT thread-safe on its own: GameServiceImpl synchronizes on the session
 * for every read/write, so there is one lock per game.
 */
public class GameSession {

    private final GameBoard board;
    private final Map<String, Robot> robots = new LinkedHashMap<>();
    private final Map<String, ProgrammingDeck> decks = new HashMap<>();
    private final Map<String, List<CardType>> submittedRegisters = new HashMap<>();
    private final Map<String, Integer> nextCheckpointByPlayer = new HashMap<>();
    private final Map<String, Boolean> readyPlayers = new HashMap<>();  
    private int round = 1;
    private TurnResolutionDto lastResolution;
    private RoundResolution activeRound; // set while registers are being resolved
    private String winnerPlayerId;
    private boolean stopped; // too few players left to race

    public GameSession(GameBoard board) {
        this.board = board;
    }

    public GameBoard getBoard() { return board; }
    public int getRound() { return round; }
    public TurnResolutionDto getLastResolution() { return lastResolution; }
    public RoundResolution getActiveRound() { return activeRound; }
    public String getWinnerPlayerId() { return winnerPlayerId; }
    public boolean hasWinner() { return winnerPlayerId != null; }
    public boolean isStopped() { return stopped; }
    /** The race cannot go on: it has a winner, or too few players are left. */
    public boolean isOver() { return hasWinner() || stopped; }

    /** Ends the race without a winner because fewer than 2 players are left. */
    public void stop() {
        stopped = true;
        activeRound = null;
    }

    public Map<String, Robot> getRobots() {
        return Collections.unmodifiableMap(robots);
    }

    public void addPlayer(String playerId, Position start, Direction facing) {
        robots.put(playerId, new Robot(playerId, start, facing));
        decks.put(playerId, new ProgrammingDeck());
        nextCheckpointByPlayer.put(playerId, 1);
    }

    public void removePlayer(String playerId) {
        Robot robot = robots.remove(playerId);
        if (activeRound != null) activeRound.removeRobot(robot);
        decks.remove(playerId);
        readyPlayers.remove(playerId);
        submittedRegisters.remove(playerId);
        nextCheckpointByPlayer.remove(playerId);
    }

    public ProgrammingDeck getDeck(String playerId) {
        ProgrammingDeck deck = decks.get(playerId);
        if (deck == null) {
            throw new IllegalStateException("Player " + playerId + " is not part of this game.");
        }
        return deck;
    }

    public void submitRegisters(String playerId, List<CardType> registers) {
        if (!robots.containsKey(playerId)) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        submittedRegisters.put(playerId, List.copyOf(registers));
    }

    public boolean allPlayersHaveSubmitted() {
        return !robots.isEmpty() && submittedRegisters.keySet().containsAll(robots.keySet());
    }

    /** Robots in a stable order (join order), so resolution is deterministic. */
    public Map<Robot, List<CardType>> buildResolutionInput() {
        Map<Robot, List<CardType>> input = new LinkedHashMap<>();
        for (Map.Entry<String, Robot> entry : robots.entrySet()) {
            List<CardType> registers = submittedRegisters.get(entry.getKey());
            if (registers != null) input.put(entry.getValue(), registers);
        }
        return input;
    }

    public boolean claimCheckpointIfNext(Robot robot) {
        if (hasWinner()) {
            return false;
        }

        String playerId = robot.getPlayerId();
        Integer nextCheckpoint = nextCheckpointByPlayer.get(playerId);
        if (nextCheckpoint == null) {
            throw new IllegalStateException("Player " + playerId + " has no checkpoint progress.");
        }

        Integer reachedCheckpoint = board.checkpointAt(robot.getPosition());
        if (!nextCheckpoint.equals(reachedCheckpoint)) {
            return false;
        }

        nextCheckpointByPlayer.put(playerId, nextCheckpoint + 1);
        if (nextCheckpoint == board.finalCheckpointNumber()) {
            winnerPlayerId = playerId;
        }
        return true;
    }

    public void claimCheckpointsForRobots() {
        robots.values().forEach(this::claimCheckpointIfNext);
    }

    public int getNextCheckpointFor(String playerId) {
        Integer nextCheckpoint = nextCheckpointByPlayer.get(playerId);
        if (nextCheckpoint == null) {
            throw new IllegalStateException("Player " + playerId + " has no checkpoint progress.");
        }
        return nextCheckpoint;
    }

    public List<Integer> getCompletedCheckpointsFor(String playerId) {
        int nextCheckpoint = getNextCheckpointFor(playerId);
        return IntStream.range(1, nextCheckpoint).boxed().toList();
    }

    /** Registers start resolving; the replay so far is shown until the round ends. */
    public void startResolution(RoundResolution round, TurnResolutionDto resolutionSoFar) {
        activeRound = round;
        lastResolution = resolutionSoFar;
    }

    /** The round stopped for a choice: clients replay what has resolved so far. */
    public void showResolutionSoFar(TurnResolutionDto resolutionSoFar) {
        lastResolution = resolutionSoFar;
    }

    public void finishRound(TurnResolutionDto resolution) {
        activeRound = null;
        readyPlayers.clear();
        lastResolution = resolution;
        submittedRegisters.clear();
        round++;
    }

    public boolean setPlayerReady(String playerId, boolean isReady) {
        if (!robots.containsKey(playerId)) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        readyPlayers.put(playerId, isReady);
        return true;
    }
}
