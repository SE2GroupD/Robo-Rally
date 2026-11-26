package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.maps.model.MapLayout;

import java.util.List;
import java.util.UUID;

/** A durable match replay, returned only to a player who participated in it. */
public record MatchReplayResponse(
        UUID matchId,
        String mapId,
        String mapName,
        MapLayout layout,
        int width,
        int height,
        int totalCheckpoints,
        String viewerPlayerId,
        List<MatchPlayerResponse> players,
        List<RoundReplayResponse> rounds
) {
    public MatchReplayResponse {
        players = List.copyOf(players);
        rounds = List.copyOf(rounds);
    }
}
