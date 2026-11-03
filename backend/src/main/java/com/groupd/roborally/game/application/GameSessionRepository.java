package com.groupd.roborally.game.application;
import com.groupd.roborally.game.domain.GameSession;
import java.util.UUID;
import java.util.function.Supplier;

/** Session lifetime only; callers coordinate access to each mutable session. */
public interface GameSessionRepository {
    GameSession find(UUID gameId);
    GameSession getOrCreate(UUID gameId, Supplier<GameSession> factory);
    void save(UUID gameId, GameSession session);
    void remove(UUID gameId);
}
