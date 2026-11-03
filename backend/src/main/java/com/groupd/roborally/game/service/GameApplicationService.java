package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.repository.GameSessionRepository;
import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.room.service.RoomService;
import com.groupd.roborally.room.service.RoomCoordinator;

import com.groupd.roborally.game.service.engine.GameEngine;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.RoomStatus;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class GameApplicationService implements GameService {

    private final RoomService roomService;
    private final GameEngine gameEngine;
    private final GameSessionRepository sessionRepository;

    private final GameEventPublisher eventPublisher;
    private final RoomCoordinator coordinator;

    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
                                  GameSessionRepository sessionRepository, GameEngine gameEngine, RoomCoordinator coordinator) {
        this.roomService = roomService;
        this.eventPublisher = eventPublisher;
        this.sessionRepository = sessionRepository;
        this.gameEngine = gameEngine;
        this.coordinator = coordinator;
    }

    /**
     * Verifies the caller is in the room (404/403 from RoomService), that the
     * room has started, and lazily creates the session from the room's players.
     */
    private GameSession getOrCreateSession(UUID gameId, String playerId) {
        GameRoom room = roomService.getRoom(gameId, playerId);
        if (room.status() != RoomStatus.STARTED) {
            throw new IllegalStateException("The game has not started yet.");
        }
        return sessionRepository.getOrCreate(gameId, () -> createSession(room));
    }

    private GameSession createSession(GameRoom room) {
        GameMap board = roomService.createGameMap(room);
        List<Position> spawns = board.getSpawnPositions();
        if (room.players().size() > spawns.size()) {
            throw new IllegalStateException("Too many players for this board (max " + spawns.size() + ").");
        }
        GameSession session = new GameSession(board);
        for (int i = 0; i < room.players().size(); i++) {
            var player = room.players().get(i);
            Position spawn = player.startPosition() == null ? spawns.get(i) : player.startPosition();
            session.addPlayer(player.playerId(), spawn, Direction.EAST);
        }
        return session;
    }

    @Override
    public PlayerHandResultResponse getPlayerHand(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            var hand = gameEngine.dealHand(session, playerId);
            return GameSnapshotFactory.createPlayerHandResult(playerId, session.getPlayerMat(playerId), hand);
        });
    }

    @Override
    public void submitPlayerRegisters(UUID gameId, String playerId, ProgramSubmission request) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            gameEngine.submitRegisters(session, playerId, request.registers());
        });
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            gameEngine.chooseAction(session, playerId, choice);
        });
    }

    @Override
    public GameStateResultResponse getGameState(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            return GameSnapshotFactory.createGameStateResult(gameId, session);
        });
    }

    @Override
    public void removePlayer(UUID gameId, String playerId) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session == null) {
                stopIfTooFewPlayers(gameId);
                return;
            }
            gameEngine.removePlayer(session, playerId);
        });
    }

    /** Nobody has opened the game yet: remember now that the race cannot go on with the players left. */
    private void stopIfTooFewPlayers(UUID gameId) {
        GameRoom room = roomService.getRoomByGameId(gameId);
        if (room != null && room.status() == RoomStatus.STARTED && !room.training()
                && room.players().size() < GameRoom.MIN_PLAYERS) {
            GameSession session = createSession(room);
            session.stop();
            sessionRepository.save(gameId, session);
        }
    }

    @Override
    public void endGame(UUID gameId) {
        coordinator.execute(gameId, () -> {
            sessionRepository.remove(gameId);
        });
    }

    @Override
    public void markPlayerReady(String gameId, String playerId, boolean isReady) {
        UUID roomId = UUID.fromString(gameId);
        coordinator.execute(roomId, () -> {
            GameSession session = getOrCreateSession(roomId, playerId);
            session.setPlayerReady(playerId, isReady);
            coordinator.publishAfterSuccess(() -> eventPublisher.publishPlayerReady(gameId, playerId, isReady));
        });
    }

}
