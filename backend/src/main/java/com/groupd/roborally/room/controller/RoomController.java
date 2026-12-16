package com.groupd.roborally.room.controller;

import com.groupd.roborally.room.dto.response.PublicRoomResponse;
import com.groupd.roborally.room.dto.request.SelectRobotRequest;
import com.groupd.roborally.room.dto.request.KickPlayerRequest;
import com.groupd.roborally.room.dto.request.SelectMapRequest;
import com.groupd.roborally.room.dto.response.RoomResponse;
import com.groupd.roborally.room.dto.request.RoomVisibilityRequest;
import com.groupd.roborally.room.dto.request.SelectStartRequest;
import com.groupd.roborally.room.dto.request.StartRoomRequest;
import com.groupd.roborally.room.dto.request.RobotNameRequest;
import com.groupd.roborally.room.dto.request.JoinRoomRequest;
import com.groupd.roborally.room.dto.request.CreateRoomRequest;
import com.groupd.roborally.room.dto.response.RobotNameSuggestionResponse;
import com.groupd.roborally.room.dto.request.DeckOptionsRequest;
import com.groupd.roborally.room.dto.request.MaxPlayersRequest;
import com.groupd.roborally.room.dto.request.JoinPublicRoomRequest;
import com.groupd.roborally.room.exception.PlayerKickedException;
import com.groupd.roborally.room.exception.IncompleteSelectionsException;
import com.groupd.roborally.room.exception.PublicRoomStatusException;
import com.groupd.roborally.room.exception.RoomFullException;
import com.groupd.roborally.room.model.ActiveRoom;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.service.RoomLifecycleService;
import com.groupd.roborally.room.service.PublicRoomService;
import com.groupd.roborally.room.service.RoomService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/games")
public class RoomController {
    private final RoomService roomService;
    private final PublicRoomService publicRoomService;
    private final RoomLifecycleService lifecycle;

    public RoomController(RoomService roomService, PublicRoomService publicRoomService, RoomLifecycleService lifecycle) {
        this.roomService = roomService;
        this.publicRoomService = publicRoomService;
        this.lifecycle = lifecycle;
    }

    @PostMapping
    public ResponseEntity<RoomResponse> createRoom(
            @RequestBody CreateRoomRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        int maxPlayers = request.maxPlayers() != null ? request.maxPlayers() : GameRoom.MAX_PLAYERS;
        GameRoom room = roomService.createRoom(request.playerName(), jwt.getSubject(), Boolean.TRUE.equals(request.training()), maxPlayers,
                Boolean.TRUE.equals(request.wormInStartingDecks()),
                Boolean.TRUE.equals(request.trojanHorseInStartingDecks()));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(createRoomResponse(room, room.hostPlayerId()));
    }

    @GetMapping("/active")
    public ResponseEntity<RoomResponse> getActiveRoom(@AuthenticationPrincipal Jwt jwt) {
        String playerId = jwt.getSubject();
        List<ActiveRoom> activeRooms = lifecycle.listActiveRooms(playerId);
        if (activeRooms.isEmpty()) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(createActiveRoomResponse(activeRooms.getFirst(), playerId));
    }

    @GetMapping("/active/list")
    public List<RoomResponse> listActiveRooms(@AuthenticationPrincipal Jwt jwt) {
        String playerId = jwt.getSubject();
        return lifecycle.listActiveRooms(playerId).stream()
                .map(active -> createActiveRoomResponse(active, playerId))
                .toList();
    }

    @GetMapping("/public")
    public List<PublicRoomResponse> listPublicRooms(@AuthenticationPrincipal Jwt jwt) {
        return publicRoomService.listPublicRooms(jwt.getSubject()).stream().map(PublicRoomResponse::mapToPublicRoomResponse).toList();
    }

    @PostMapping("/public/{gameId}/join")
    public ResponseEntity<RoomResponse> joinPublicRoom(
            @PathVariable UUID gameId,
            @RequestBody JoinPublicRoomRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        String playerId = jwt.getSubject();
        GameRoom room = publicRoomService.joinPublicRoom(gameId, request.playerName(), playerId);
        return ResponseEntity.ok(createRoomResponse(room, playerId));
    }

    @GetMapping("/public/{gameId}/rejoin")
    public RoomResponse rejoinPublicRoom(@PathVariable UUID gameId, @AuthenticationPrincipal Jwt jwt) {
        String playerId = jwt.getSubject();
        return createRoomResponse(publicRoomService.rejoinPublicRoom(gameId, playerId), playerId);
    }

    @PutMapping("/{gameId}/visibility")
    public RoomResponse setVisibility(
            @PathVariable UUID gameId,
            @RequestBody RoomVisibilityRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request.publicRoom() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "Room visibility is required.");
        }
        return createRoomResponse(publicRoomService.setVisibility(gameId, jwt.getSubject(), request.publicRoom()), jwt.getSubject());
    }

    @PutMapping("/{gameId}/max-players")
    public RoomResponse setMaxPlayers(
            @PathVariable UUID gameId,
            @RequestBody MaxPlayersRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request.maxPlayers() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "Player limit is required.");
        }
        return createRoomResponse(roomService.setMaxPlayers(gameId, jwt.getSubject(), request.maxPlayers()), jwt.getSubject());
    }

    @PutMapping("/{gameId}/deck-options")
    public RoomResponse setDeckOptions(
            @PathVariable UUID gameId,
            @RequestBody DeckOptionsRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request.wormInStartingDecks() == null && request.trojanHorseInStartingDecks() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "A deck option is required.");
        }
        return createRoomResponse(roomService.setDeckOptions(gameId, jwt.getSubject(), request.wormInStartingDecks(),
                request.trojanHorseInStartingDecks()), jwt.getSubject());
    }

    @PostMapping("/join")
    public ResponseEntity<RoomResponse> joinRoom(
            @RequestBody JoinRoomRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String playerId = jwt.getSubject();
        GameRoom room = roomService.joinRoom(request.roomCode(), request.playerName(), playerId);
        return ResponseEntity.ok(createRoomResponse(room, playerId));
    }

    @GetMapping("/{gameId}")
    public RoomResponse getRoom(
            @PathVariable UUID gameId,
            @AuthenticationPrincipal Jwt jwt) {

        String securePlayerId = jwt.getSubject();
        return createRoomResponse(roomService.getRoom(gameId, securePlayerId), securePlayerId);
    }

    /** The game session is created lazily from the room's players on first game request. */
    @PostMapping("/{gameId}/start")
    public RoomResponse startRoom(
            @PathVariable UUID gameId,
            @RequestBody(required = false) StartRoomRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String securePlayerId = jwt.getSubject();
        boolean autoAssignMissing = request != null && Boolean.TRUE.equals(request.autoAssignMissing());
        return createRoomResponse(roomService.startRoom(gameId, securePlayerId, autoAssignMissing), securePlayerId);
    }

    @PostMapping("/{gameId}/leave")
    public ResponseEntity<Void> leaveRoom(
            @PathVariable UUID gameId,
            @AuthenticationPrincipal Jwt jwt) {

        String securePlayerId = jwt.getSubject();
        lifecycle.leave(gameId, securePlayerId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{gameId}/kick")
    public RoomResponse kickPlayer(
            @PathVariable UUID gameId,
            @RequestBody KickPlayerRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        if (request.playerId() == null || request.playerId().isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a player to kick.");
        }
        GameRoom room = lifecycle.kick(gameId, jwt.getSubject(), request.playerId(), request.reason());
        return createRoomResponse(room, jwt.getSubject());
    }

    @PostMapping("/{gameId}/robot")
    public RoomResponse selectRobot(
            @PathVariable UUID gameId,
            @RequestBody SelectRobotRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        String playerId = jwt.getSubject();
        GameRoom room = roomService.selectRobot(gameId, playerId, request.avatarId());

        return createRoomResponse(room, playerId);
    }

    @PutMapping("/{gameId}/robot-name")
    public RoomResponse setRobotName(
            @PathVariable UUID gameId,
            @RequestBody RobotNameRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        return createRoomResponse(roomService.setRobotName(gameId, jwt.getSubject(), request.robotName()), jwt.getSubject());
    }

    /** Offers the player a name from the room's shared pool that no other robot has or has been offered. */
    @PostMapping("/{gameId}/robot-name/suggestion")
    public RobotNameSuggestionResponse suggestRobotName(
            @PathVariable UUID gameId,
            @AuthenticationPrincipal Jwt jwt) {

        return new RobotNameSuggestionResponse(roomService.suggestRobotName(gameId, jwt.getSubject()));
    }

    @PostMapping("/{gameId}/start-tile")
    public RoomResponse selectStart(
            @PathVariable UUID gameId,
            @RequestBody SelectStartRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        var room = roomService.selectStart(gameId, jwt.getSubject(), request.position(), request.mapId());
        return createRoomResponse(room, jwt.getSubject());
    }

    @PostMapping("/{gameId}/map")
    public RoomResponse selectMap(
            @PathVariable UUID gameId,
            @RequestBody SelectMapRequest request,
            @AuthenticationPrincipal Jwt jwt) {

        return createRoomResponse(
                roomService.selectMap(gameId, jwt.getSubject(), request.mapId()), jwt.getSubject());
    }
    @ExceptionHandler(IncompleteSelectionsException.class)
    public ResponseEntity<Map<String, String>> handleIncompleteSelections(IncompleteSelectionsException exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(Map.of(
                "code", "INCOMPLETE_SELECTIONS", "message", exception.getReason()));
    }

    /** A full room gets its own error code so the client can tell it apart from other join conflicts. */
    @ExceptionHandler(RoomFullException.class)
    public ResponseEntity<Map<String, Object>> handleRoomFull(RoomFullException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "error", "ROOM_FULL",
                "message", exception.getMessage(),
                "playerCount", exception.getPlayerCount(),
                "maxPlayers", exception.getMaxPlayers()));
    }

    @ExceptionHandler(PublicRoomStatusException.class)
    public ResponseEntity<Map<String, Object>> handlePublicRoomStatus(PublicRoomStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(Map.of(
                "roomStatus", exception.getRoomStatus(),
                "message", exception.getReason()));
    }

    /** A kicked player gets error KICKED and the host's reason (null when none was given). */
    @ExceptionHandler(PlayerKickedException.class)
    public ResponseEntity<Map<String, Object>> handleKicked(PlayerKickedException exception) {
        var body = new HashMap<String, Object>();
        body.put("error", "KICKED");
        body.put("message", exception.getMessage());
        body.put("reason", exception.getKickReason());
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(body);
    }

    private RoomResponse createRoomResponse(GameRoom room, String playerId) {
        return RoomResponse.mapToRoomResponse(room, playerId, roomService.getStartTiles(room), publicRoomService.isPublic(room.gameId()),
                roomService.getReservedRobotNames(room));
    }

    private RoomResponse createActiveRoomResponse(ActiveRoom active, String playerId) {
        GameRoom room = active.room();
        Long pauseEndsAtEpochMs = active.pauseEndsAt() != null ? active.pauseEndsAt().toEpochMilli() : null;
        return RoomResponse.mapToActiveRoomResponse(room, playerId, roomService.getStartTiles(room), publicRoomService.isPublic(room.gameId()),
                roomService.getReservedRobotNames(room), active.paused(), pauseEndsAtEpochMs);
    }
}
