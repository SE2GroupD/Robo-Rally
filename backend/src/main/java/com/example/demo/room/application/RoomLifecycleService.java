package com.example.demo.room.application;

import com.example.demo.game.application.GameService;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.room.domain.KickReason;
import org.springframework.stereotype.Service;
import java.util.UUID;

/** Coordinates lobby membership with its optional active Game (domainModel.md).
 * Shared per-room atomic coordination is introduced in step 5.
 */
@Service
public class RoomLifecycleService {
    private final RoomService rooms;
    private final GameService games;
    public RoomLifecycleService(RoomService rooms, GameService games) {
        this.rooms = rooms;
        this.games = games;
    }
    public void leave(UUID gameId, String playerId) {
        GameRoom room = rooms.getRoom(gameId, playerId);
        boolean host = room.hostPlayerId().equals(playerId);
        rooms.leaveRoom(gameId, playerId);
        if (host) games.endGame(gameId);
        else games.removePlayer(gameId, playerId);
    }
    public GameRoom kick(UUID gameId, String hostId, String playerId, KickReason reason) {
        GameRoom room = rooms.kickPlayer(gameId, hostId, playerId, reason);
        games.removePlayer(gameId, playerId);
        return room;
    }
}
