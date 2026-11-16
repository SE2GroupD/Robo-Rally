package com.groupd.roborally.game.repository;
import com.groupd.roborally.game.model.GameSession;
import org.springframework.stereotype.Repository;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

@Repository
public class InMemoryGameSessionRepository implements GameSessionRepository {
    private final ConcurrentHashMap<UUID, GameSession> sessionsByGameId = new ConcurrentHashMap<>();
    public GameSession find(UUID gameId) { return sessionsByGameId.get(gameId); }
    public GameSession getOrCreate(UUID gameId, Supplier<GameSession> factory) {
        return sessionsByGameId.computeIfAbsent(gameId, id -> factory.get());
    }
    public void save(UUID gameId, GameSession session) { sessionsByGameId.put(gameId, session); }
    public void remove(UUID gameId) { sessionsByGameId.remove(gameId); }
}
