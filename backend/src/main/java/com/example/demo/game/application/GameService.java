package com.example.demo.game.application;

import com.example.demo.game.api.BoardStateDto;
import com.example.demo.game.api.PlayerHandDto;
import com.example.demo.game.api.ProgramRegisterDto;
import com.example.demo.game.domain.CardType;

import java.util.UUID;

public interface GameService {

    /** The player's current hand (dealt on first request each round). */
    PlayerHandDto getPlayerHand(UUID gameId, String playerId);

    /** Locks in the player's registers; resolves the round when the last player locks in. */
    void submitPlayerRegisters(UUID gameId, String playerId, ProgramRegisterDto request);

    /** The player's pick for the interactive card the round is waiting on. */
    void chooseAction(UUID gameId, String playerId, CardType choice);

    /** Board, robots, lock-in status and the last round's replay. */
    BoardStateDto getBoardState(UUID gameId, String playerId);

    /** A non-host player left mid-game. */
    void removePlayer(UUID gameId, String playerId);

    /** The room closed. */
    void endGame(UUID gameId);

    /** Marks a player as ready or not ready. */
    void markPlayerReady(String gameId, String playerId, boolean isReady);
}
