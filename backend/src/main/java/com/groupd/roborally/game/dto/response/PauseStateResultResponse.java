package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.PauseVoteStatus;

import java.util.List;
import java.util.Map;

public record PauseStateResultResponse(
        int round,
        String requestedByPlayerId,
        PauseVoteStatus status,
        Map<String, Boolean> votes,
        Long voteEndsAtEpochMs,
        Long requestedResumeAtEpochMs,
        Long pauseEndsAtEpochMs,
        List<String> resumeReadyPlayerIds,
        boolean pausedInCurrentRound) {
    public PauseStateResultResponse {
        votes = Map.copyOf(votes);
        resumeReadyPlayerIds = List.copyOf(resumeReadyPlayerIds);
    }
}
