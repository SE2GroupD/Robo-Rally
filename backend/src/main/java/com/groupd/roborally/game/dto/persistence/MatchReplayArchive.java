package com.groupd.roborally.game.dto.persistence;

import com.groupd.roborally.game.dto.response.MatchPlayerResponse;
import com.groupd.roborally.game.dto.response.RoundReplayResponse;
import com.groupd.roborally.maps.model.MapLayout;

import java.util.List;

/** Versioned replay document stored with a finished match. */
public record MatchReplayArchive(
        int version,
        String mapId,
        String mapName,
        MapLayout layout,
        int width,
        int height,
        int totalCheckpoints,
        List<MatchPlayerResponse> players,
        List<RoundReplayResponse> rounds
) {
    public MatchReplayArchive {
        players = List.copyOf(players);
        rounds = List.copyOf(rounds);
    }
}
