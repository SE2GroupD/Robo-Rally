package com.groupd.roborally.game.model;

import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import com.groupd.roborally.room.model.RoomPlayer;

/**
 * Live state of one started room: gameMap, robots, each player's playerMat, the
 * registers submitted this round, and the last round's replay.
 * NOT thread-safe on its own: application operations use shared per-room
 * coordination.
 */
public class GameSession {

    private final GameMap gameMap;
    private final Map<String, Robot> robots = new LinkedHashMap<>();
    private final Map<String, PlayerMat> playerMats = new HashMap<>();
    private final Map<String, List<Card>> submittedRegisters = new HashMap<>();
    private final Map<String, Integer> nextCheckpointByPlayer = new HashMap<>();
    private final Map<String, Boolean> readyPlayers = new HashMap<>();
    private int round = 1;
    private long revision = 1;
    private RoundReplay lastResolution;
    private final List<RoundReplay> replayHistory = new java.util.ArrayList<>();
    private RoundResolution activeRound; // set while registers are being resolved
    private String winnerPlayerId;
    private boolean stopped; // too few players left to race
    private boolean historyRecorded;

    private List<RoomPlayer> originalParticipants = List.of();

    private final Map<String, Integer> departedPlayerCheckpoints =
        new HashMap<>();

    public GameSession(GameMap gameMap) {
        this.gameMap = gameMap;
    }

    public void initializeParticipants(List<RoomPlayer> players) {
        if (originalParticipants.isEmpty()) {
            originalParticipants = List.copyOf(players);
        }
    }

    public List<RoomPlayer> getOriginalParticipants() {
        return originalParticipants;
    }

    public int getHistoricalCompletedCheckpoints(String playerId) {
        if (departedPlayerCheckpoints.containsKey(playerId)) {
            return departedPlayerCheckpoints.get(playerId);
        }

        return getCompletedCheckpointsFor(playerId).size();
    }

    public GameMap getGameMap() { return gameMap; }
    public int getRound() { return round; }
    public long getRevision() { return revision; }
    public void advanceRevision() { revision++; }
    public Map<String, Boolean> getReadyPlayers() { return Map.copyOf(readyPlayers); }
    public RoundReplay getLastResolution() { return lastResolution; }
    public List<RoundReplay> getReplayHistory() { return List.copyOf(replayHistory); }
    public RoundResolution getActiveRound() { return activeRound; }
    public String getWinnerPlayerId() { return winnerPlayerId; }
    public boolean hasWinner() { return winnerPlayerId != null; }
    public boolean isStopped() { return stopped; }
    /** The race cannot go on: it has a winner, or too few players are left. */
    public boolean isOver() {
        return hasWinner() || stopped;
    }

    public boolean isHistoryRecorded() {
        return historyRecorded;
    }

    public void markHistoryRecorded() {
        this.historyRecorded = true;
    }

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
        playerMats.put(playerId, new PlayerMat());
        nextCheckpointByPlayer.put(playerId, 1);
    }

    /**
     * Adds a player with a ready-made mat, for rule tests that need a known draw
     * pile.
     */
    public void addPlayer(String playerId, Position start, Direction facing, PlayerMat playerMat) {
        addPlayer(playerId, start, facing);
        playerMats.put(playerId, playerMat);
    }

    public void removePlayer(String playerId) {
    if (nextCheckpointByPlayer.containsKey(playerId)) {
        departedPlayerCheckpoints.put(
            playerId,
            getCompletedCheckpointsFor(playerId).size()
        );
    }

    Robot robot = robots.remove(playerId);

    if (activeRound != null)
        activeRound.removeRobot(robot);

    playerMats.remove(playerId);
    readyPlayers.remove(playerId);
    submittedRegisters.remove(playerId);
    nextCheckpointByPlayer.remove(playerId);
}

    public PlayerMat getPlayerMat(String playerId) {
        PlayerMat playerMat = playerMats.get(playerId);
        if (playerMat == null) {
            throw new IllegalStateException("Player " + playerId + " is not part of this game.");
        }
        return playerMat;
    }

    public Map<String, PlayerMat> getPlayerMats() {
        return Collections.unmodifiableMap(playerMats);
    }

    public void submitRegisters(String playerId, List<Card> registers) {
        if (!robots.containsKey(playerId)) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        submittedRegisters.put(playerId, List.copyOf(registers));
    }

    public boolean haveAllPlayersSubmitted() {
        return !robots.isEmpty() && submittedRegisters.keySet().containsAll(robots.keySet());
    }

    /** Robots in a stable order (join order), so resolution is deterministic. */
    public Map<Robot, List<Card>> buildResolutionInput() {
        Map<Robot, List<Card>> input = new LinkedHashMap<>();
        for (Map.Entry<String, Robot> entry : robots.entrySet()) {
            List<Card> registers = submittedRegisters.get(entry.getKey());
            if (registers != null)
                input.put(entry.getValue(), registers);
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

        Integer reachedCheckpoint = gameMap.findCheckpointAt(robot.getPosition());
        if (!nextCheckpoint.equals(reachedCheckpoint)) {
            return false;
        }

        nextCheckpointByPlayer.put(playerId, nextCheckpoint + 1);
        if (nextCheckpoint == gameMap.getFinalCheckpointNumber()) {
            winnerPlayerId = playerId;
        }
        return true;
    }

    public List<CheckpointEvent> claimCheckpointsForRobots() {
        return robots.values().stream()
                .filter(this::claimCheckpointIfNext)
                .map(robot -> new CheckpointEvent(robot.getPlayerId(), getNextCheckpointFor(robot.getPlayerId()) - 1))
                .toList();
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

    /**
     * Registers start resolving; the replay so far is shown until the round ends.
     */
    public void startResolution(RoundResolution round, RoundReplay resolutionSoFar) {
        activeRound = round;
        lastResolution = resolutionSoFar;
    }

    /** The round stopped for a choice: clients replay what has resolved so far. */
    public void showResolutionSoFar(RoundReplay resolutionSoFar) {
        lastResolution = resolutionSoFar;
    }

    public void finishRound(RoundReplay resolution) {
        activeRound = null;
        readyPlayers.clear();
        lastResolution = resolution;
        replayHistory.add(resolution);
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

    public void restoreState(
            int round,
            Map<String, Integer> checkpoints,
            Map<String, PlayerMat> restoredMats) {
        this.round = round;
        this.nextCheckpointByPlayer.clear();
        this.nextCheckpointByPlayer.putAll(checkpoints);
        this.playerMats.clear();
        this.playerMats.putAll(restoredMats);

        this.submittedRegisters.clear();
        for (Map.Entry<String, PlayerMat> entry : restoredMats.entrySet()) {
            PlayerMat mat = entry.getValue();
            if (mat.isLockedIn() && !mat.getLockedRegisters().isEmpty()) {
                this.submittedRegisters.put(entry.getKey(), List.copyOf(mat.getLockedRegisters()));
            }
        }
    }
}
