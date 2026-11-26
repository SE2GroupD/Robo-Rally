package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.repository.GameSessionRepository;
import com.groupd.roborally.room.service.RoomCoordinator;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class DefaultPlayerPresenceService implements PlayerPresenceService {

    private static final Duration DISCONNECT_THRESHOLD = Duration.ofSeconds(20);

    private final ConcurrentHashMap<UUID, ConcurrentHashMap<String, Instant>> lastSeenByGame = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, Set<String>> disconnectedByGame = new ConcurrentHashMap<>();
    private final GameSessionRepository sessionRepository;
    private final GameEventPublisher eventPublisher;
    private final RoomCoordinator coordinator;
    private final ObjectProvider<GameService> gameServiceProvider;

    public DefaultPlayerPresenceService(
            GameSessionRepository sessionRepository,
            GameEventPublisher eventPublisher,
            RoomCoordinator coordinator,
            ObjectProvider<GameService> gameServiceProvider) {
        this.sessionRepository = sessionRepository;
        this.eventPublisher = eventPublisher;
        this.coordinator = coordinator;
        this.gameServiceProvider = gameServiceProvider;
    }

    @Override
    public void recordActivity(UUID gameId, String playerId) {
        if (gameId == null || playerId == null)
            return;
        lastSeenByGame
                .computeIfAbsent(gameId, id -> new ConcurrentHashMap<>())
                .put(playerId, Instant.now());

        Set<String> disconnected = disconnectedByGame.get(gameId);
        if (disconnected != null && disconnected.remove(playerId)) {
            broadcastPresenceChange(gameId);
        }
    }

    @Override
    public List<String> getDisconnectedPlayers(UUID gameId) {
        return List.copyOf(disconnectedByGame.getOrDefault(gameId, Set.of()));
    }

    @Override
    public void clearGame(UUID gameId) {
        lastSeenByGame.remove(gameId);
        disconnectedByGame.remove(gameId);
    }

    @Override
    @Scheduled(fixedRate = 2_000)
    public void sweepDisconnectedPlayers() {
        Instant now = Instant.now();
        for (var entry : lastSeenByGame.entrySet()) {
            UUID gameId = entry.getKey();
            GameSession session = sessionRepository.find(gameId);
            if (session == null || session.isOver()) {
                clearGame(gameId);
                continue;
            }
            Set<String> currentlyDisconnected = new HashSet<>();
            for (String playerId : session.getRobots().keySet()) {
                Instant lastSeen = entry.getValue().get(playerId);
                if (lastSeen != null && Duration.between(lastSeen, now).compareTo(DISCONNECT_THRESHOLD) >= 0) {
                    currentlyDisconnected.add(playerId);
                }
            }
            Set<String> previous = disconnectedByGame.put(gameId, ConcurrentHashMap.newKeySet());
            disconnectedByGame.get(gameId).addAll(currentlyDisconnected);
            if (!currentlyDisconnected.equals(previous == null ? Set.of() : previous)) {
                broadcastPresenceChange(gameId);
            }
            GameService gameService = gameServiceProvider.getIfAvailable();
            if (gameService != null) {
                gameService.tickPauseTimers(gameId);
                boolean hasConnectedPlayer = currentlyDisconnected.size() < session.getRobots().size();
                if (hasConnectedPlayer) {
                    for (String disconnectedId : currentlyDisconnected) {
                        gameService.handleDisconnectedPlayerTimeout(gameId, disconnectedId);
                    }
                }
            }
        }
    }

    private void broadcastPresenceChange(UUID gameId) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session == null)
                return;
            session.advanceRevision();
            GameStateResultResponse snapshot = GameSnapshotFactory.createGameStateResult(
                    gameId, session, getDisconnectedPlayers(gameId));
            coordinator.publishAfterSuccess(() -> eventPublisher.publishGameState(snapshot));
        });
    }
}