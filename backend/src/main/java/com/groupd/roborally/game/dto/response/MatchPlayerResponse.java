package com.groupd.roborally.game.dto.response;

public record MatchPlayerResponse(
        String playerId,
        String playerName,
        Integer avatarId,
        String robotName,
        int rank,
        int completedCheckpoints,
        boolean won
) {}
