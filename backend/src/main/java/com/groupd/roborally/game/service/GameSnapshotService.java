package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.GameSnapshotResponse;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.room.model.GameRoom;

import java.util.Optional;
import java.util.UUID;

public interface GameSnapshotService {
    void saveSnapshot(GameRoom room, GameSession session);

    Optional<GameSnapshotResponse> loadSnapshot(UUID gameId);

    void deleteSnapshot(UUID gameId);

    GameSession restoreSession(GameSnapshotResponse dto, GameMap gameMap);
}