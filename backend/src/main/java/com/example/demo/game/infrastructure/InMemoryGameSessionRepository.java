package com.example.demo.game.infrastructure;
import com.example.demo.game.application.GameSessionRepository;
import com.example.demo.game.domain.GameSession;
import org.springframework.stereotype.Repository;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

@Repository
public class InMemoryGameSessionRepository implements GameSessionRepository {
    private final ConcurrentHashMap<UUID, GameSession> sessions = new ConcurrentHashMap<>();
    public GameSession find(UUID gameId) { return sessions.get(gameId); }
    public GameSession getOrCreate(UUID gameId, Supplier<GameSession> factory) {
        return sessions.computeIfAbsent(gameId, id -> factory.get());
    }
    public void save(UUID gameId, GameSession session) { sessions.put(gameId, session); }
    public void remove(UUID gameId) { sessions.remove(gameId); }
}
