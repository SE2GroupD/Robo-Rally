package com.groupd.roborally.game.model;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;
import com.groupd.roborally.room.model.RoomPlayer;

/**
 * Live state of one started room: gameMap, robots, each player's playerMat, the
 * registers submitted this round, and the last round's replay.
 * NOT thread-safe on its own: application operations use shared per-room
 * coordination.
 */
public class GameSession {

    public static final Duration PAUSE_VOTE_DURATION = Duration.ofSeconds(15);
    public static final Duration PAUSE_DURATION = Duration.ofMinutes(2);
    private static final Duration ACTIVATION_ACK_TIMEOUT = Duration.ofMinutes(1);

    private final GameMap gameMap;
    private final Map<String, Robot> robots = new LinkedHashMap<>();
    private final Map<String, PlayerMat> playerMats = new HashMap<>();
    private final Map<String, List<Card>> submittedRegisters = new HashMap<>();
    private final Map<String, Integer> nextCheckpointByPlayer = new HashMap<>();
    private final Map<String, Boolean> readyPlayers = new HashMap<>();
    /** How many registers each player has filled while programming. Only the number is kept, never the cards. */
    private final Map<String, Integer> registerProgress = new HashMap<>();
    private final Map<String, List<Card>> programDrafts = new HashMap<>();
    private int round = 1;
    private long revision = 1;
    private RoundReplay lastResolution;
    private final List<RoundReplay> replayHistory = new java.util.ArrayList<>();
    private final Map<String, List<CardType>> autoPrograms = new HashMap<>();
    private final Map<String, List<Integer>> autoRegisterIndexes = new HashMap<>();
    private final Map<String, Integer> autoProgramRounds = new HashMap<>();
    private InteractiveChoiceDeadline choiceDeadline;
    private java.util.UUID choicePresentationId;
    private String timedOutChoicePlayerId;
    private CardType timedOutChoiceCard;
    private RoundResolution activeRound; // set while registers are being resolved
    private String winnerPlayerId;
    private boolean stopped; // too few players left to race
    private boolean historyRecorded;
    private PauseState pauseState;
    private Instant activationAckDeadline;
    private Integer pausedInRound;
    private Instant programmingTimerDeadline;
    private Long frozenProgrammingTimerRemainingMs;
    private Instant choiceTimerDeadline;
    private Long frozenChoiceTimerRemainingMs;
    private InteractiveChoiceDeadline frozenInteractiveChoiceDeadline;
    private Long frozenInteractiveChoiceRemainingMs;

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
    public java.time.Instant getProgrammingDeadline() { return programmingTimerDeadline; }
    public void setProgrammingDeadline(java.time.Instant deadline) {
        programmingTimerDeadline = deadline;
        frozenProgrammingTimerRemainingMs = null;
    }
    public void setAutoProgram(String playerId, List<CardType> registers, List<Integer> indexes) {
        autoPrograms.put(playerId, List.copyOf(registers));
        autoRegisterIndexes.put(playerId, List.copyOf(indexes));
        autoProgramRounds.put(playerId, round);
    }
    public List<CardType> getAutoProgram(String playerId) { return autoPrograms.getOrDefault(playerId, List.of()); }
    public List<Integer> getAutoRegisterIndexes(String playerId) { return autoRegisterIndexes.getOrDefault(playerId, List.of()); }
    public Integer getAutoProgramRound(String playerId) { return autoProgramRounds.get(playerId); }
    public void clearAutoProgram(String playerId) {
        autoPrograms.remove(playerId);
        autoRegisterIndexes.remove(playerId);
        autoProgramRounds.remove(playerId);
    }
    public java.util.UUID getChoicePresentationId() { return choicePresentationId; }
    public void setChoicePresentationId(java.util.UUID id) { choicePresentationId = id; }
    public InteractiveChoiceDeadline getChoiceDeadline() { return choiceDeadline; }
    public void setChoiceDeadline(InteractiveChoiceDeadline deadline) { choiceDeadline = deadline; }
    public String getTimedOutChoicePlayerId() { return timedOutChoicePlayerId; }
    public void setTimedOutChoicePlayerId(String playerId) { timedOutChoicePlayerId = playerId; if (playerId == null) timedOutChoiceCard = null; }
    public CardType getTimedOutChoiceCard() { return timedOutChoiceCard; }
    public void setTimedOutChoiceCard(CardType card) { timedOutChoiceCard = card; }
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
        setProgrammingDeadline(null);
        activeRound = null;
        clearChoiceDeadlines();
        pauseState = null;
        activationAckDeadline = null;
    }

    public Map<String, Robot> getRobots() {
        return Collections.unmodifiableMap(robots);
    }

    public void addPlayer(String playerId, Position start, Direction facing) {
        addPlayer(playerId, start, facing, false);
    }

    /** Adds a player whose starting deck holds a Worm card if {@code wormInDeck}. */
    public void addPlayer(String playerId, Position start, Direction facing, boolean wormInDeck) {
        addPlayer(playerId, start, facing, wormInDeck, false);
    }

    /** Adds a player whose starting deck holds a Worm and/or a Trojan Horse if the room's options are on. */
    public void addPlayer(String playerId, Position start, Direction facing, boolean wormInDeck, boolean trojanHorseInDeck) {
        robots.put(playerId, new Robot(playerId, start, facing));
        playerMats.put(playerId, new PlayerMat(wormInDeck, trojanHorseInDeck));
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
        registerProgress.remove(playerId);
        submittedRegisters.remove(playerId);
        nextCheckpointByPlayer.remove(playerId);
        if (pauseState != null) {
            pauseState.removePlayer(playerId);
        }
        if (choiceDeadline != null && playerId.equals(choiceDeadline.playerId())) {
            choiceDeadline = null;
            choicePresentationId = null;
        }
        if (frozenInteractiveChoiceDeadline != null && playerId.equals(frozenInteractiveChoiceDeadline.playerId())) {
            frozenInteractiveChoiceDeadline = null;
            frozenInteractiveChoiceRemainingMs = null;
            choicePresentationId = null;
        }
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
        programDrafts.remove(playerId);
        registerProgress.remove(playerId);
    }

    /** Stores a player's private, validated five-slot programming draft. */
    public void setProgramDraft(String playerId, List<Card> registers) {
        PlayerMat mat = getPlayerMat(playerId);
        if (mat.isLockedIn() || activeRound != null || isOver()) {
            throw new IllegalStateException("Programming is closed right now.");
        }
        if (registers == null || registers.size() != PlayerMat.REGISTER_COUNT) {
            throw new IllegalArgumentException("A draft must have exactly five slots.");
        }
        PlayerMat.validateFirstRegister(registers);
        List<Card> available = new java.util.ArrayList<>(mat.getCurrentHand());
        for (Card card : registers) {
            if (card != null && !available.remove(card)) {
                throw new IllegalArgumentException("A selected card is not in the player's hand.");
            }
        }
        programDrafts.put(playerId, Collections.unmodifiableList(new java.util.ArrayList<>(registers)));
        setRegisterProgress(playerId, (int) registers.stream().filter(java.util.Objects::nonNull).count());
    }

    public List<Card> getProgramDraft(String playerId) {
        getPlayerMat(playerId);
        return programDrafts.getOrDefault(playerId, Collections.nCopies(PlayerMat.REGISTER_COUNT, null));
    }

    /**
     * Remembers how many of the player's registers are filled while they are still programming. Only the number is
     * stored: which cards sit in which registers stays hidden until activation.
     */
    public void setRegisterProgress(String playerId, int filledRegisters) {
        if (!robots.containsKey(playerId)) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        if (filledRegisters < 0 || filledRegisters > PlayerMat.REGISTER_COUNT) {
            throw new IllegalArgumentException(
                    "Filled registers must be between 0 and " + PlayerMat.REGISTER_COUNT + ".");
        }
        if (filledRegisters == 0) {
            registerProgress.remove(playerId);
        } else {
            registerProgress.put(playerId, filledRegisters);
        }
    }

    /** The number of filled registers the player last reported, 0 if none. Does not count a submitted program. */
    public int getRegisterProgress(String playerId) {
        return registerProgress.getOrDefault(playerId, 0);
    }

    /**
     * How many registers each player has filled, in join order: all {@value PlayerMat#REGISTER_COUNT} once the
     * program is submitted (by the player, or filled in for them), the reported number before that.
     */
    public Map<String, Integer> getRegisterCounts() {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String playerId : robots.keySet()) {
            PlayerMat playerMat = playerMats.get(playerId);
            boolean submitted = playerMat != null && playerMat.isLockedIn();
            counts.put(playerId, submitted ? PlayerMat.REGISTER_COUNT : getRegisterProgress(playerId));
        }
        return Collections.unmodifiableMap(counts);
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
        setProgrammingDeadline(null);
        activeRound = round;
        lastResolution = resolutionSoFar;
    }

    /** The round stopped for a choice: clients replay what has resolved so far. */
    public void showResolutionSoFar(RoundReplay resolutionSoFar) {
        lastResolution = resolutionSoFar;
    }

    public void finishRound(RoundReplay resolution) {
        setProgrammingDeadline(null);
        activeRound = null;
        readyPlayers.clear();
        lastResolution = resolution;
        replayHistory.add(resolution);
        submittedRegisters.clear();
        registerProgress.clear();
        if (isOver() || (pauseState != null && pauseState.getStatus() != PauseVoteStatus.OPEN && !isPausePending())) {
            pauseState = null;
        }
        programDrafts.clear();
        clearChoiceDeadlines();
        round++;
    }

    private void clearChoiceDeadlines() {
        choiceDeadline = null;
        choicePresentationId = null;
        frozenInteractiveChoiceDeadline = null;
        frozenInteractiveChoiceRemainingMs = null;
    }

    public PauseState getPauseState() {
        return pauseState;
    }

    public boolean isPaused() {
        return pauseState != null && pauseState.getStatus() == PauseVoteStatus.PASSED;
    }

    public boolean isPausePending() {
        return pauseState != null && pauseState.getStatus() == PauseVoteStatus.PENDING_ACTIVATION;
    }

    public boolean isPauseVoteOpen() {
        return pauseState != null && pauseState.getStatus() == PauseVoteStatus.OPEN;
    }

    public boolean isPauseBlockingTimers() {
        return isPaused() || isPauseVoteOpen();
    }

    public boolean hasPausedInCurrentRound() {
        return pausedInRound != null && pausedInRound == round;
    }

    public void startProgrammingTimer(Duration duration, Instant now) {
        if (isPaused()) {
            frozenProgrammingTimerRemainingMs = Math.max(0L, duration.toMillis());
            programmingTimerDeadline = null;
        } else {
            programmingTimerDeadline = now.plus(duration);
            frozenProgrammingTimerRemainingMs = null;
        }
    }

    public Long getProgrammingTimerRemainingMs(Instant now) {
        if (frozenProgrammingTimerRemainingMs != null) {
            return frozenProgrammingTimerRemainingMs;
        }
        if (programmingTimerDeadline == null) {
            return null;
        }
        return Math.max(0L, Duration.between(now, programmingTimerDeadline).toMillis());
    }

    public void startChoiceTimer(Duration duration, Instant now) {
        if (isPaused()) {
            frozenChoiceTimerRemainingMs = Math.max(0L, duration.toMillis());
            choiceTimerDeadline = null;
        } else {
            choiceTimerDeadline = now.plus(duration);
            frozenChoiceTimerRemainingMs = null;
        }
    }

    public Long getChoiceTimerRemainingMs(Instant now) {
        if (frozenChoiceTimerRemainingMs != null) {
            return frozenChoiceTimerRemainingMs;
        }
        if (choiceTimerDeadline == null) {
            return null;
        }
        return Math.max(0L, Duration.between(now, choiceTimerDeadline).toMillis());
    }

    public Set<String> getConnectedPlayers(Collection<String> disconnectedPlayerIds) {
        Set<String> disconnected = disconnectedPlayerIds == null ? Set.of() : Set.copyOf(disconnectedPlayerIds);
        Set<String> connected = new LinkedHashSet<>();
        for (String id : robots.keySet()) {
            if (!disconnected.contains(id)) {
                connected.add(id);
            }
        }
        if (connected.isEmpty() && !robots.isEmpty()) {
            connected.addAll(robots.keySet());
        }
        return connected;
    }

    public void requestPause(String playerId, Collection<String> disconnectedPlayerIds, Instant now) {
        requestPause(playerId, disconnectedPlayerIds, now, now.plus(PAUSE_DURATION));
    }

    public void requestPause(
            String playerId,
            Collection<String> disconnectedPlayerIds,
            Instant now,
            Instant requestedResumeAt) {
        if (isOver()) {
            throw new IllegalStateException("The match is already complete.");
        }
        if (!robots.containsKey(playerId)) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        if (isPaused()) {
            throw new IllegalStateException("The game is already paused.");
        }
        if (isPausePending()) {
            throw new IllegalStateException("A pause has already been approved for the end of activation.");
        }
        if (pauseState != null && pauseState.getStatus() == PauseVoteStatus.OPEN) {
            throw new IllegalStateException("A pause vote is already open.");
        }
        if (hasPausedInCurrentRound()) {
            throw new IllegalStateException("The game can only be paused once per round.");
        }
        Instant targetResumeAt = requestedResumeAt == null ? now.plus(PAUSE_DURATION) : requestedResumeAt;
        if (!targetResumeAt.isAfter(now)) {
            throw new IllegalArgumentException("Resume time must be in the future.");
        }
        pauseState = new PauseState(round, playerId, now.plus(PAUSE_VOTE_DURATION), targetResumeAt);
        // Freeze live timers immediately while the pause vote is open so a special-card choice
        // or programming timer cannot expire and auto-pick while players are voting.
        freezeTimers(now);
        evaluateOpenPauseVote(disconnectedPlayerIds, now, false);
    }

    public void castPauseVote(String playerId, boolean approve, Collection<String> disconnectedPlayerIds, Instant now) {
        if (!robots.containsKey(playerId)) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        if (pauseState == null || pauseState.getStatus() != PauseVoteStatus.OPEN) {
            throw new IllegalStateException("There is no open pause vote.");
        }
        if (pauseState.getVoteEndsAt() != null && !now.isBefore(pauseState.getVoteEndsAt())) {
            evaluateOpenPauseVote(disconnectedPlayerIds, now, true);
            return;
        }
        pauseState.recordVote(playerId, approve);
        evaluateOpenPauseVote(disconnectedPlayerIds, now, false);
    }

    public void setResumeReady(String playerId, boolean ready, Collection<String> disconnectedPlayerIds, Instant now) {
        if (!robots.containsKey(playerId)) {
            throw new IllegalStateException("Player " + playerId + " has no robot in this session.");
        }
        if (!isPaused()) {
            throw new IllegalStateException("The game is not currently paused.");
        }
        pauseState.setResumeReady(playerId, ready);
        if (areAllPlayersRejoinedAndReady(disconnectedPlayerIds)) {
            resumeFromPause(now);
        }
    }

    public void prolongPause(Instant newResumeAt, Instant now) {
        if (!isPaused()) {
            throw new IllegalStateException("The game is not currently paused.");
        }
        if (newResumeAt == null || !newResumeAt.isAfter(now)
                || (pauseState.getPauseEndsAt() != null && !newResumeAt.isAfter(pauseState.getPauseEndsAt()))) {
            throw new IllegalArgumentException("New resume time must be later than the current scheduled resume time.");
        }
        pauseState.prolong(newResumeAt);
    }

    public boolean isPauseScheduleExpired(Instant now) {
        return isPaused() && pauseState.getPauseEndsAt() != null && !now.isBefore(pauseState.getPauseEndsAt());
    }

    public boolean areAllPlayersRejoinedAndReady(Collection<String> disconnectedPlayerIds) {
        if (!isPaused() || robots.isEmpty()) {
            return false;
        }
        Set<String> disconnected = disconnectedPlayerIds == null ? Set.of() : Set.copyOf(disconnectedPlayerIds);
        for (String id : robots.keySet()) {
            if (disconnected.contains(id) || !pauseState.getResumeReadyPlayerIds().contains(id)) {
                return false;
            }
        }
        return true;
    }

    public boolean tickPauseTimers(Collection<String> disconnectedPlayerIds, Instant now) {
        if (pauseState == null || isOver()) {
            return false;
        }
        if (pauseState.getStatus() == PauseVoteStatus.OPEN) {
            boolean expired = pauseState.getVoteEndsAt() != null && !now.isBefore(pauseState.getVoteEndsAt());
            return evaluateOpenPauseVote(disconnectedPlayerIds, now, expired);
        }
        if (isPausePending()) {
            return applyPendingPause(disconnectedPlayerIds, now);
        }
        if (pauseState.getStatus() == PauseVoteStatus.PASSED) {
            if (areAllPlayersRejoinedAndReady(disconnectedPlayerIds) || isPauseScheduleExpired(now)) {
                resumeFromPause(now);
                return true;
            }
        }
        return false;
    }

    private boolean evaluateOpenPauseVote(
            Collection<String> disconnectedPlayerIds,
            Instant now,
            boolean forceExpire) {
        if (pauseState == null || pauseState.getStatus() != PauseVoteStatus.OPEN) {
            return false;
        }
        Set<String> connected = getConnectedPlayers(disconnectedPlayerIds);
        int totalConnected = Math.max(1, connected.size());
        long yesVotes = connected.stream()
                .filter(id -> Boolean.TRUE.equals(pauseState.getVotes().get(id)))
                .count();
        long noVotes = connected.stream()
                .filter(id -> Boolean.FALSE.equals(pauseState.getVotes().get(id)))
                .count();
        long unvotedConnected = Math.max(0L, totalConnected - yesVotes - noVotes);

        if (yesVotes * 2 > totalConnected) {
            if (activeRound != null || hasActivationViewers(disconnectedPlayerIds)) {
                pauseState.waitForActivation();
                restoreFrozenTimers(now);
                applyPendingPause(disconnectedPlayerIds, now);
            } else {
                enterPause(now);
            }
            return true;
        }
        if (forceExpire || (yesVotes + unvotedConnected) * 2 <= totalConnected) {
            pauseState.markFailed();
            restoreFrozenTimers(now);
            return true;
        }
        return false;
    }

    public boolean applyPendingPause(Collection<String> disconnectedPlayerIds, Instant now) {
        if (!isPausePending() || isOver() || activeRound != null) {
            return false;
        }
        // Start the fallback once the final replay is ready, so an interactive choice can take its full time.
        if (activationAckDeadline == null) {
            activationAckDeadline = now.plus(ACTIVATION_ACK_TIMEOUT);
        }
        if (now.isBefore(activationAckDeadline) && hasActivationViewers(disconnectedPlayerIds)) {
            return false;
        }
        activationAckDeadline = null;
        enterPause(now);
        return true;
    }

    private boolean hasActivationViewers(Collection<String> disconnectedPlayerIds) {
        // Once the programming countdown starts (even if frozen during an open pause vote),
        // clients have already moved on from the replay.
        Collection<String> disconnected = disconnectedPlayerIds == null ? List.of() : disconnectedPlayerIds;
        return programmingTimerDeadline == null && frozenProgrammingTimerRemainingMs == null
                && playerMats.entrySet().stream()
                        .anyMatch(entry -> !disconnected.contains(entry.getKey()) && entry.getValue().isWatchingActivation());
    }

    private void freezeTimers(Instant now) {
        if (programmingTimerDeadline != null) {
            frozenProgrammingTimerRemainingMs = Math.max(0L, Duration.between(now, programmingTimerDeadline).toMillis());
            programmingTimerDeadline = null;
        }
        if (choiceTimerDeadline != null) {
            frozenChoiceTimerRemainingMs = Math.max(0L, Duration.between(now, choiceTimerDeadline).toMillis());
            choiceTimerDeadline = null;
        }
        if (choiceDeadline != null) {
            frozenInteractiveChoiceDeadline = choiceDeadline;
            frozenInteractiveChoiceRemainingMs = Math.max(0L, Duration.between(now, choiceDeadline.expiresAt()).toMillis());
            choiceDeadline = null;
        }
    }

    private void restoreFrozenTimers(Instant now) {
        if (frozenProgrammingTimerRemainingMs != null) {
            programmingTimerDeadline = now.plusMillis(frozenProgrammingTimerRemainingMs);
            frozenProgrammingTimerRemainingMs = null;
        }
        if (frozenChoiceTimerRemainingMs != null) {
            choiceTimerDeadline = now.plusMillis(frozenChoiceTimerRemainingMs);
            frozenChoiceTimerRemainingMs = null;
        }
        if (frozenInteractiveChoiceDeadline != null && frozenInteractiveChoiceRemainingMs != null) {
            String choicePlayerId = frozenInteractiveChoiceDeadline.playerId();
            Robot choiceRobot = robots.get(choicePlayerId);
            boolean stillValidChoice = !isOver()
                    && choiceRobot != null
                    && (activeRound == null || activeRound.isWaitingForCardChoice(choiceRobot));
            if (stillValidChoice) {
                choiceDeadline = new InteractiveChoiceDeadline(
                        choicePlayerId,
                        frozenInteractiveChoiceDeadline.registerNumber(),
                        now.plusMillis(frozenInteractiveChoiceRemainingMs));
            }
            frozenInteractiveChoiceDeadline = null;
            frozenInteractiveChoiceRemainingMs = null;
        }
    }

    private void enterPause(Instant now) {
        pausedInRound = round;
        freezeTimers(now);
        Instant targetEnd = pauseState.getRequestedResumeAt();
        if (targetEnd == null || !targetEnd.isAfter(now)) {
            targetEnd = now.plus(PAUSE_DURATION);
        }
        pauseState.markPassed(round, now, targetEnd);
    }

    public void resumeFromPause(Instant now) {
        restoreFrozenTimers(now);
        if (pauseState != null) {
            pauseState.markResumed();
        }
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
