package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.response.MatchHistoryResponse;
import com.groupd.roborally.game.dto.response.MatchReplayResponse;
import com.groupd.roborally.game.service.MatchHistoryService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/history")
public class MatchHistoryController {

    private static final Logger LOGGER = LoggerFactory.getLogger(MatchHistoryController.class);

    private final MatchHistoryService matchHistoryService;

    public MatchHistoryController(MatchHistoryService matchHistoryService) {
        this.matchHistoryService = matchHistoryService;
    }

    @GetMapping
    public ResponseEntity<List<MatchHistoryResponse>> getMyMatchHistory(@AuthenticationPrincipal Jwt jwt) {
        String playerId = jwt.getSubject();
        LOGGER.info("GET /api/history requested: playerId={}", playerId);
        List<MatchHistoryResponse> history = matchHistoryService.getPlayerMatchHistory(playerId);
        LOGGER.info("GET /api/history completed: playerId={}, matches={}", playerId, history.size());
        return ResponseEntity.ok(history);
    }

    @GetMapping("/{matchId}/replay")
    public ResponseEntity<MatchReplayResponse> getMatchReplay(
            @PathVariable UUID matchId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        return ResponseEntity.of(matchHistoryService.getMatchReplay(matchId, jwt.getSubject()));
    }
}
