package com.groupd.roborally.room.service;

import com.groupd.roborally.game.service.GameService;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.KickReason;
import org.springframework.stereotype.Service;
import java.util.UUID;

/** Coordinates lobby membership with its optional active Game (domainModel.md).
 * Room and session changes finish before any captured notifications are published.
 */
@Service
public class RoomLifecycleService {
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
    public void leave(UUID gameId, String playerId) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomService.getRoom(gameId, playerId);
            boolean host = room.hostPlayerId().equals(playerId);
            roomService.leaveRoom(gameId, playerId);
            if (host) {
                gameService.endGame(gameId);
                publicRoomService.removeRoom(gameId);
            } else {
                gameService.removePlayer(gameId, playerId);
            }
        });
    }
    public GameRoom kick(UUID gameId, String hostId, String playerId, KickReason reason) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = roomService.kickPlayer(gameId, hostId, playerId, reason);
            gameService.removePlayer(gameId, playerId);
            return room;
        });
    }
}
