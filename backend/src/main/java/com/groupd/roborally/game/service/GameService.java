package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.GameRecoveryResultResponse;
import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;

import java.time.Instant;
import java.util.UUID;

public interface GameService {

    /** The player's current hand (dealt on first request each round). */
    PlayerHandResultResponse getPlayerHand(UUID gameId, String playerId);

    /** The player's client has shown the round's activation, so their next hand may be dealt. */
    void finishActivation(UUID gameId, String playerId, int round);

    /**
     * Locks in the player's registers; resolves the round when the last player
     * locks in.
     */
    void submitPlayerRegisters(UUID gameId, String playerId, ProgramSubmission request);

    /**
     * Records how many registers the player has filled so far, for the other players' player list. Only the number
     * is kept. A player who already submitted is ignored.
     */
    void updateRegisterProgress(UUID gameId, String playerId, int filledRegisters, Integer expectedRound);

    void updateProgramDraft(UUID gameId, String playerId, java.util.List<CardType> registers, Integer expectedRound);

    /** The player's pick for the interactive card the round is waiting on. */
    void startChoiceTimer(UUID gameId, String playerId, UUID presentationId);

    void chooseAction(UUID gameId, String playerId, CardType choice);

    void chooseAction(UUID gameId, String playerId, CardType choice, Integer expectedRound);

    void chooseAction(UUID gameId, String playerId, CardType choice, Integer expectedRound, java.time.Instant expectedDeadline);

    /** The player of a rebooted robot picks which way it faces. */
    void chooseRebootDirection(UUID gameId, String playerId, Direction direction, Integer expectedRound);

    /** Board, robots, lock-in status and the last round's replay. */
    GameStateResultResponse getGameState(UUID gameId, String playerId);

    void ensureSessionStarted(UUID gameId, String playerId);
    
    /** A non-host player left mid-game. */
    void removePlayer(UUID gameId, String playerId);

    /** The room closed. */
    void endGame(UUID gameId);

    /** Marks a player as ready or not ready. */
    void markPlayerReady(String gameId, String playerId, boolean isReady);

    void markPlayerReady(String gameId, String playerId, boolean isReady, Integer expectedRound);

    GameRecoveryResultResponse getRecoverySnapshot(UUID gameId, String playerId);

    void handleDisconnectedPlayerTimeout(UUID gameId, String playerId);

    void requestPause(UUID gameId, String playerId);

    void requestPause(UUID gameId, String playerId, Instant resumeAt);

    void castPauseVote(UUID gameId, String playerId, boolean approve);

    void setResumeReady(UUID gameId, String playerId, boolean ready);

    void prolongPause(UUID gameId, String hostPlayerId, Instant newResumeAt);

    void resumePauseEarly(UUID gameId, String hostPlayerId);

    void tickPauseTimers(UUID gameId);

    /** Returns read-only session status (over / paused / resume deadline) without creating a session or recording presence. */
    default ActiveGameStatus getActiveGameStatus(UUID gameId) {
        return ActiveGameStatus.NOT_STARTED;
    }
}
