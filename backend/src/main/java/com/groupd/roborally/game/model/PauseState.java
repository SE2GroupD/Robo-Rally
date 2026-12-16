package com.groupd.roborally.game.model;

import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * Tracks a pause vote and active scheduled pause window for a single round (US76).
 */
public class PauseState {

    private int round;
    private final String requestedByPlayerId;
    private PauseVoteStatus status;
    private final Map<String, Boolean> votes = new LinkedHashMap<>();
    private Instant voteEndsAt;
    private Instant requestedResumeAt;
    private Instant pausedAt;
    private Instant pauseEndsAt;
    private final Set<String> resumeReadyPlayerIds = new LinkedHashSet<>();

    public PauseState(int round, String requestedByPlayerId, Instant voteEndsAt, Instant requestedResumeAt) {
        this.round = round;
        this.requestedByPlayerId = requestedByPlayerId;
        this.status = PauseVoteStatus.OPEN;
        this.votes.put(requestedByPlayerId, true);
        this.voteEndsAt = voteEndsAt;
        this.requestedResumeAt = requestedResumeAt;
    }

    public int getRound() {
        return round;
    }

    public String getRequestedByPlayerId() {
        return requestedByPlayerId;
    }

    public PauseVoteStatus getStatus() {
        return status;
    }

    public Map<String, Boolean> getVotes() {
        return Collections.unmodifiableMap(votes);
    }

    public Instant getVoteEndsAt() {
        return voteEndsAt;
    }

    public Instant getRequestedResumeAt() {
        return requestedResumeAt;
    }

    public Instant getPausedAt() {
        return pausedAt;
    }

    public Instant getPauseEndsAt() {
        return pauseEndsAt;
    }

    public Set<String> getResumeReadyPlayerIds() {
        return Collections.unmodifiableSet(resumeReadyPlayerIds);
    }

    public void recordVote(String playerId, boolean approve) {
        votes.put(playerId, approve);
    }

    public void waitForActivation() {
        this.status = PauseVoteStatus.PENDING_ACTIVATION;
        this.voteEndsAt = null;
    }

    public void markPassed(int round, Instant pausedAt, Instant pauseEndsAt) {
        this.round = round;
        this.status = PauseVoteStatus.PASSED;
        this.voteEndsAt = null;
        this.pausedAt = pausedAt;
        this.pauseEndsAt = pauseEndsAt;
        this.requestedResumeAt = pauseEndsAt;
        this.resumeReadyPlayerIds.clear();
    }

    public void prolong(Instant newResumeAt) {
        this.pauseEndsAt = newResumeAt;
        this.requestedResumeAt = newResumeAt;
    }

    public void markFailed() {
        this.status = PauseVoteStatus.FAILED;
        this.voteEndsAt = null;
        this.pausedAt = null;
        this.pauseEndsAt = null;
        this.resumeReadyPlayerIds.clear();
    }

    public void markResumed() {
        this.status = PauseVoteStatus.RESUMED;
        this.voteEndsAt = null;
        this.pausedAt = null;
        this.pauseEndsAt = null;
        this.resumeReadyPlayerIds.clear();
    }

    public void setResumeReady(String playerId, boolean ready) {
        if (ready) {
            resumeReadyPlayerIds.add(playerId);
        } else {
            resumeReadyPlayerIds.remove(playerId);
        }
    }

    public void removePlayer(String playerId) {
        votes.remove(playerId);
        resumeReadyPlayerIds.remove(playerId);
    }
}
