package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.PauseVoteStatus;

import java.util.List;
import java.util.Map;

public record PauseStateResponse(
        int round,
        String requestedByPlayerId,
        PauseVoteStatus status,
        Map<String, Boolean> votes,
        Long voteEndsAtEpochMs,
        Long requestedResumeAtEpochMs,
        Long pauseEndsAtEpochMs,
        List<String> resumeReadyPlayerIds,
        boolean pausedInCurrentRound) {
}
