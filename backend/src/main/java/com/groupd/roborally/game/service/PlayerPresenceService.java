package com.groupd.roborally.game.service;

import java.util.List;
import java.util.UUID;

public interface PlayerPresenceService {
    public void recordActivity(UUID gameId, String playerId);

    public List<String> getDisconnectedPlayers(UUID gameId);

    public void clearGame(UUID gameId);

    public void sweepDisconnectedPlayers();
}