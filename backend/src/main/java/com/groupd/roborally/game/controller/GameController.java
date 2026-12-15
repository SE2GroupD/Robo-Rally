package com.groupd.roborally.game.controller;

import java.util.HashMap;
import java.util.Map;
import com.groupd.roborally.room.exception.PlayerKickedException;
import com.groupd.roborally.game.dto.response.GameRecoveryResponse;
import com.groupd.roborally.game.mapper.GameStateMapper;
import com.groupd.roborally.game.dto.response.GameStateResponse;
import com.groupd.roborally.game.dto.request.ChooseActionRequest;
import com.groupd.roborally.game.dto.request.RegisterProgressRequest;
import com.groupd.roborally.game.dto.request.PauseProlongRequest;
import com.groupd.roborally.game.dto.request.PauseReadyRequest;
import com.groupd.roborally.game.dto.request.PauseRequest;
import com.groupd.roborally.game.dto.request.PauseVoteRequest;
import com.groupd.roborally.game.dto.request.ProgramDraftRequest;
import com.groupd.roborally.game.dto.request.SubmitProgramRequest;
import com.groupd.roborally.game.dto.response.PlayerHandResponse;
import com.groupd.roborally.game.service.GameService;
import com.groupd.roborally.game.service.ProgramSubmission;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/game")
public class GameController {

    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    @GetMapping("/{roomId}/hand")
    public ResponseEntity<PlayerHandResponse> getPlayerHand(
            @PathVariable UUID roomId,
            @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity
                .ok(GameStateMapper.mapToPlayerHandResponse(gameService.getPlayerHand(roomId, jwt.getSubject())));
    }

    /** Reports that the caller's client has shown the round's activation; only then is their next hand dealt. */
    @PostMapping("/{roomId}/activation/{round}/finished")
    public ResponseEntity<Void> activationFinished(@PathVariable UUID roomId, @PathVariable int round,
            @AuthenticationPrincipal Jwt jwt) {
        gameService.finishActivation(roomId, jwt.getSubject(), round);
        return ResponseEntity.noContent().build();
    }

    /**
     * Locks in registers. The round resolves automatically when the last player
     * locks in.
     */
    @PostMapping("/{roomId}/registers")
    public ResponseEntity<String> submitRegisters(
            @PathVariable UUID roomId,
            @RequestBody SubmitProgramRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        if (request.registers() == null || request.registers().size() != 5) {
            return ResponseEntity.badRequest().body("Must submit exactly 5 cards.");
        }
        gameService.submitPlayerRegisters(roomId, jwt.getSubject(),
                new ProgramSubmission(request.registers(), request.expectedRound()));
        return ResponseEntity.ok("Registers locked in successfully.");
    }

    /**
     * Tells the other players how many registers this player has filled so far.
     * Only the number is accepted, so
     * which cards were placed stays hidden until activation.
     */
    @PutMapping("/{roomId}/register-progress")
    public ResponseEntity<Void> reportRegisterProgress(
            @PathVariable UUID roomId,
            @RequestBody RegisterProgressRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request.filledRegisters() == null) {
            throw new IllegalArgumentException("The number of filled registers is required.");
        }
        gameService.updateRegisterProgress(roomId, jwt.getSubject(), request.filledRegisters(),
                request.expectedRound());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{roomId}/program-draft")
    public ResponseEntity<Void> updateProgramDraft(@PathVariable UUID roomId,
            @RequestBody ProgramDraftRequest request, @AuthenticationPrincipal Jwt jwt) {
        gameService.updateProgramDraft(roomId, jwt.getSubject(), request.registers(), request.expectedRound());
        return ResponseEntity.noContent().build();
    }

    /**
     * Answers what the round is waiting on: the action an interactive card (Weasel
     * or Sandbox Routine) becomes
     * ({@code choice}), or the facing of a rebooted robot ({@code direction}). The
     * round carries on once nobody is left choosing.
     */
    @PostMapping("/{roomId}/choice/{presentationId}/ready")
    public ResponseEntity<Void> choiceReady(@PathVariable UUID roomId, @PathVariable UUID presentationId,
            @AuthenticationPrincipal Jwt jwt) {
        gameService.startChoiceTimer(roomId, jwt.getSubject(), presentationId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{roomId}/choice")
    public ResponseEntity<Void> choose(
            @PathVariable UUID roomId,
            @RequestBody ChooseActionRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request.direction() != null) {
            gameService.chooseRebootDirection(roomId, jwt.getSubject(), request.direction(), request.expectedRound());
        } else {
            if (request.expectedDeadline() == null) {
                throw new IllegalArgumentException("The choice deadline is required.");
            }
            gameService.chooseAction(roomId, jwt.getSubject(), request.choice(), request.expectedRound(), request.expectedDeadline());
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{roomId}/state")
    public ResponseEntity<GameStateResponse> getGameState(
            @PathVariable UUID roomId,
            @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity
                .ok(GameStateMapper.mapToGameStateResponse(gameService.getGameState(roomId, jwt.getSubject())));
    }

    @GetMapping("/{roomId}/snapshot")
    public GameRecoveryResponse getRecoverySnapshot(
            @PathVariable UUID roomId, @AuthenticationPrincipal Jwt jwt) {
        var snapshot = gameService.getRecoverySnapshot(roomId, jwt.getSubject());
        return new GameRecoveryResponse(
                GameStateMapper.mapToGameStateResponse(snapshot.state()),
                GameStateMapper.mapToPlayerHandResponse(snapshot.hand()));
    }

    @PostMapping("/{roomId}/pause/request")
    public ResponseEntity<Void> requestPause(
            @PathVariable UUID roomId,
            @RequestBody(required = false) PauseRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request != null && request.resumeAtEpochMs() != null) {
            gameService.requestPause(roomId, jwt.getSubject(), Instant.ofEpochMilli(request.resumeAtEpochMs()));
        } else {
            gameService.requestPause(roomId, jwt.getSubject());
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{roomId}/pause/vote")
    public ResponseEntity<Void> castPauseVote(
            @PathVariable UUID roomId,
            @RequestBody PauseVoteRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        gameService.castPauseVote(roomId, jwt.getSubject(), request.approve());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{roomId}/pause/ready")
    public ResponseEntity<Void> setResumeReady(
            @PathVariable UUID roomId,
            @RequestBody PauseReadyRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        gameService.setResumeReady(roomId, jwt.getSubject(), request.ready());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{roomId}/pause/prolong")
    public ResponseEntity<Void> prolongPause(
            @PathVariable UUID roomId,
            @RequestBody PauseProlongRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request == null || request.resumeAtEpochMs() == null) {
            throw new IllegalArgumentException("A new resume time is required.");
        }
        gameService.prolongPause(roomId, jwt.getSubject(), Instant.ofEpochMilli(request.resumeAtEpochMs()));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{roomId}/pause/resume-early")
    public ResponseEntity<Void> resumePauseEarly(
            @PathVariable UUID roomId,
            @AuthenticationPrincipal Jwt jwt) {
        gameService.resumePauseEarly(roomId, jwt.getSubject());
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(PlayerKickedException.class)
    public ResponseEntity<Map<String, Object>> handlePlayerKicked(
            PlayerKickedException exception) {
        var body = new HashMap<String, Object>();
        body.put("error", "KICKED");
        body.put("message", exception.getMessage());
        body.put("reason", exception.getKickReason());
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(body);
    }

    // --- Exception Handlers ---

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<String> handleIllegalArgument(IllegalArgumentException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<String> handleIllegalState(IllegalStateException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ex.getMessage());
    }
}
