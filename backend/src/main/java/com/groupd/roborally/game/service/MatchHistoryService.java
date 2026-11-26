package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.MatchHistoryResponse;
import com.groupd.roborally.game.dto.response.MatchReplayResponse;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.room.model.GameRoom;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MatchHistoryService {

    /**
     * Persists the final outcome and standings of a finished game session.
     */
    void recordMatch(GameRoom room, GameSession session);

    /**
     * Retrieves all match history records for a given authenticated player.
     */
    List<MatchHistoryResponse> getPlayerMatchHistory(String playerId);

    /** Returns a saved replay only when the authenticated player participated in the match. */
    Optional<MatchReplayResponse> getMatchReplay(UUID matchId, String playerId);
}
