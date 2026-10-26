package com.example.demo.service;

import com.example.demo.dto.TurnResolutionDto;
import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.GameBoard;
import com.example.demo.model.Position;
import com.example.demo.model.ProgrammingDeck;
import com.example.demo.model.Robot;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

/**
 * The live state of one started game: its board, the players in it, which round it is,
 * the registers submitted this round, the last round's replay and who has won.
 * (A {@code GameRoom} is the lobby before the game starts; this is what exists after.)
 * <p>
 * Holds state only. The rules that change it live in service.engine: MovementResolver
 * moves robots, CheckpointService decides who scores and wins.
 * <p>
 * NOT thread-safe on its own: GameServiceImpl synchronizes on the ActiveGame for every
 * read/write, so there is one lock per game.
 */
public class ActiveGame {

    private final GameBoard board;
    private final Map<String, PlayerState> players = new LinkedHashMap<>(); // join order
    private int round = 1;
    private TurnResolutionDto lastResolution;
    private String winnerPlayerId;

    public ActiveGame(GameBoard board) {
        this.board = board;
    }

    public GameBoard getBoard() { return board; }
    public int getRound() { return round; }
    public TurnResolutionDto getLastResolution() { return lastResolution; }
    public String getWinnerPlayerId() { return winnerPlayerId; }
    public boolean hasWinner() { return winnerPlayerId != null; }

    // players

    public Map<String, Robot> getRobots() {
        Map<String, Robot> robots = new LinkedHashMap<>();
        players.forEach((id, player) -> robots.put(id, player.robot()));
        return Collections.unmodifiableMap(robots);
    }

    public void addPlayer(String playerId, Position start, Direction facing) {
        addRobot(new Robot(playerId, start, facing));
    }

    public void addRobot(Robot robot) {
        players.put(robot.getPlayerId(), new PlayerState(robot, new ProgrammingDeck()));
    }

    public void removePlayer(String playerId) {
        players.remove(playerId);
    }

    public ProgrammingDeck getDeck(String playerId) {
        PlayerState player = players.get(playerId);
        if (player == null) {
            throw new IllegalStateException("Player " + playerId + " is not part of this game.");
        }
        return player.deck();
    }

    // this round's programming

    public void submitRegisters(String playerId, List<CardType> registers) {
        requirePlayer(playerId).submit(registers);
    }

    public boolean allPlayersHaveSubmitted() {
        return !players.isEmpty() && players.values().stream().allMatch(PlayerState::hasSubmitted);
    }

    /** Robots in a stable order (join order), so resolution is deterministic. */
    public Map<Robot, List<CardType>> buildResolutionInput() {
        Map<Robot, List<CardType>> input = new LinkedHashMap<>();
        for (PlayerState player : players.values()) {
            if (player.hasSubmitted()) input.put(player.robot(), player.submittedRegisters());
        }
        return input;
    }

    // checkpoint progress (CheckpointService decides when it changes)

    public int getNextCheckpointFor(String playerId) {
        PlayerState player = players.get(playerId);
        if (player == null) {
            throw new IllegalStateException("Player " + playerId + " has no checkpoint progress.");
        }
        return player.nextCheckpoint();
    }

    public List<Integer> getCompletedCheckpointsFor(String playerId) {
        return IntStream.range(1, getNextCheckpointFor(playerId)).boxed().toList();
    }

    public void advanceCheckpointFor(String playerId) {
        getNextCheckpointFor(playerId); // fails for unknown players
        players.get(playerId).advanceCheckpoint();
    }

    public void declareWinner(String playerId) {
        if (winnerPlayerId == null) {
            winnerPlayerId = playerId;
        }
    }

    // readiness

    public boolean setPlayerReady(String playerId, boolean isReady) {
        requirePlayer(playerId).setReady(isReady);
        return true;
    }

    // round lifecycle

    public void finishRound(TurnResolutionDto resolution) {
        players.values().forEach(PlayerState::startNewRound);
        lastResolution = resolution;
        round++;
    }

    private PlayerState requirePlayer(String playerId) {
        PlayerState player = players.get(playerId);
        if (player == null) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        return player;
    }
}
