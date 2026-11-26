package com.groupd.roborally.game.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record MatchHistoryResponse(
        UUID matchId,
        String roomCode,
        String mapId,
        String mapName,
        boolean training,
        Instant playedAt,
        int rounds,
        int totalCheckpoints,
        String status,
        String winnerPlayerId,
        String winnerPlayerName,
        MatchPlayerResponse myResult,
        List<MatchPlayerResponse> standings,
        boolean replayAvailable
) {}
