package com.groupd.roborally.room.service;

import com.groupd.roborally.game.service.ActiveGameStatus;
import com.groupd.roborally.game.service.GameService;
import com.groupd.roborally.room.model.ActiveRoom;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.room.model.RoomStatus;
import org.springframework.stereotype.Service;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/** Coordinates lobby membership with its optional active Game (domainModel.md).
 * Room and session changes finish before any captured notifications are published.
 */
@Service
public class RoomLifecycleService {
    private static final Comparator<ActiveRoom> ACTIVE_ROOM_ORDER = Comparator
            .comparing(ActiveRoom::paused).reversed()
            .thenComparing(ActiveRoom::pauseEndsAt, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(entry -> entry.room().roomCode());

    private final RoomService roomService;
    private final GameService gameService;
    private final PublicRoomService publicRoomService;
    private final RoomCoordinator coordinator;
    public RoomLifecycleService(RoomService roomService, GameService gameService, PublicRoomService publicRoomService, RoomCoordinator coordinator) {
        this.roomService = roomService;
        this.gameService = gameService;
        this.publicRoomService = publicRoomService;
        this.coordinator = coordinator;
    }

    /**
     * Lists all non-finished STARTED rooms the player belongs to, enriched with pause state
     * and sorted with paused matches (soonest resume deadline first) at the top.
     */
    public List<ActiveRoom> listActiveRooms(String playerId) {
        return roomService.findActiveRoomsForPlayer(playerId).stream()
                .map(room -> {
                    ActiveGameStatus status = gameService.getActiveGameStatus(room.gameId());
                    if (status == null) {
                        status = ActiveGameStatus.NOT_STARTED;
                    }
                    return status.over() ? null : new ActiveRoom(room, status.paused(), status.pauseEndsAt());
                })
                .filter(entry -> entry != null)
                .sorted(ACTIVE_ROOM_ORDER)
                .toList();
    }
    public void leave(UUID gameId, String playerId) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomService.getRoom(gameId, playerId);
            boolean host = room.hostPlayerId().equals(playerId);

            if (room.status() == RoomStatus.STARTED) {
                gameService.ensureSessionStarted(gameId, playerId);
            }

            if (host) {
                gameService.endGame(gameId);
                roomService.leaveRoom(gameId, playerId);
                publicRoomService.finishRoom(room);
            } else {
                roomService.leaveRoom(gameId, playerId);
                gameService.removePlayer(gameId, playerId);
            }
        });
    }
    public GameRoom kick(
            UUID gameId,
            String hostId,
            String playerId,
            KickReason reason
    ) {
        return coordinator.execute(gameId, () -> {
            GameRoom originalRoom =
                    roomService.getRoom(gameId, hostId);

            if (originalRoom.status() == RoomStatus.STARTED
                    && originalRoom.hostPlayerId().equals(hostId)
                    && !hostId.equals(playerId)
                    && originalRoom.players().stream()
                        .anyMatch(p -> p.playerId().equals(playerId))) {

                gameService.ensureSessionStarted(gameId, hostId);
            }

            GameRoom room = roomService.kickPlayer(
                gameId, hostId, playerId, reason
            );

            gameService.removePlayer(gameId, playerId);

            return room;
        });
    }
}
