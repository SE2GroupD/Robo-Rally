package com.groupd.roborally.room.application;

import com.groupd.roborally.game.application.GameService;
import com.groupd.roborally.room.domain.GameRoom;
import com.groupd.roborally.room.domain.KickReason;
import org.springframework.stereotype.Service;
import java.util.UUID;

/** Coordinates lobby membership with its optional active Game (domainModel.md).
 * Shared per-room atomic coordination is introduced in step 5.
 */
@Service
public class RoomLifecycleService {
    private final RoomService roomService;
    private final GameService gameService;
    public RoomLifecycleService(RoomService roomService, GameService gameService) {
        this.roomService = roomService;
        this.gameService = gameService;
    }
    public void leave(UUID gameId, String playerId) {
        GameRoom room = roomService.getRoom(gameId, playerId);
        boolean host = room.hostPlayerId().equals(playerId);
        roomService.leaveRoom(gameId, playerId);
        if (host) gameService.endGame(gameId);
        else gameService.removePlayer(gameId, playerId);
    }
    public GameRoom kick(UUID gameId, String hostId, String playerId, KickReason reason) {
        GameRoom room = roomService.kickPlayer(gameId, hostId, playerId, reason);
        gameService.removePlayer(gameId, playerId);
        return room;
    }
}
