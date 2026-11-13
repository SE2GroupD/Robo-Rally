package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.dto.response.GameRecoveryResultResponse;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.UUID;

@Service
public class GameApplicationService implements GameService {

    private static final Logger LOGGER = LoggerFactory.getLogger(GameApplicationService.class);

    private final RoomService roomService;
    private final GameEngine gameEngine;
    private final GameSessionRepository sessionRepository;

    private final GameEventPublisher eventPublisher;
    private final RoomCoordinator coordinator;
    private final MatchHistoryService matchHistoryService;

    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
                                  GameSessionRepository sessionRepository, GameEngine gameEngine, RoomCoordinator coordinator) {
        this(roomService, eventPublisher, sessionRepository, gameEngine, coordinator, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
                                  GameSessionRepository sessionRepository, GameEngine gameEngine,
                                  RoomCoordinator coordinator,
                                  MatchHistoryService matchHistoryService) {
        this.roomService = roomService;
        this.eventPublisher = eventPublisher;
        this.sessionRepository = sessionRepository;
        this.gameEngine = gameEngine;
        this.coordinator = coordinator;
        this.matchHistoryService = matchHistoryService;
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
            boolean needsHand = !session.getPlayerMat(playerId).isLockedIn() && session.getPlayerMat(playerId).getCurrentHand().isEmpty();
            var hand = gameEngine.dealHand(session, playerId);
            if (needsHand) publishChangedState(gameId, session);
            return GameSnapshotFactory.createPlayerHandResult(playerId, session.getPlayerMat(playerId), hand);
        });
    }

    @Override
    public void submitPlayerRegisters(UUID gameId, String playerId, ProgramSubmission request) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, request.expectedRound());
            gameEngine.submitRegisters(session, playerId, request.registers());
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice) {
        chooseAction(gameId, playerId, choice, null);
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice, Integer expectedRound) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, expectedRound);
            gameEngine.chooseAction(session, playerId, choice);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void chooseRebootDirection(UUID gameId, String playerId, Direction direction, Integer expectedRound) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, expectedRound);
            gameEngine.chooseRebootDirection(session, playerId, direction);
            publishChangedState(gameId, session);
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
            if (session.getRobots().containsKey(playerId)) {
                gameEngine.removePlayer(session, playerId);
                publishChangedState(gameId, session);
            }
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
            publishChangedState(gameId, session);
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
        markPlayerReady(gameId, playerId, isReady, null);
    }

    @Override
    public void markPlayerReady(String gameId, String playerId, boolean isReady, Integer expectedRound) {
        UUID roomId = UUID.fromString(gameId);
        coordinator.execute(roomId, () -> {
            GameSession session = getOrCreateSession(roomId, playerId);
            requireCurrentRound(session, expectedRound);
            session.setPlayerReady(playerId, isReady);
            publishChangedState(roomId, session);
            coordinator.publishAfterSuccess(() -> eventPublisher.publishPlayerReady(gameId, playerId, isReady));
        });
    }

    @Override
    public GameRecoveryResultResponse getRecoverySnapshot(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            var playerMat = session.getPlayerMat(playerId);
            if (!session.isOver() && !playerMat.isLockedIn() && playerMat.getCurrentHand().isEmpty()) {
                gameEngine.dealHand(session, playerId);
                publishChangedState(gameId, session);
            }
            var hand = GameSnapshotFactory.createPlayerHandResult(playerId, playerMat,
                    playerMat.isLockedIn() ? List.of() : playerMat.getCurrentHand());
            return new GameRecoveryResultResponse(GameSnapshotFactory.createGameStateResult(gameId, session), hand);
        });
    }

    private void publishChangedState(UUID gameId, GameSession session) {
        session.advanceRevision();
        if (session.isOver() && !session.isHistoryRecorded()) {
            LOGGER.info("Match ended: gameId={}, winnerPlayerId={}, stopped={}",
                    gameId, session.getWinnerPlayerId(), session.isStopped());
            if (matchHistoryService == null) {
                LOGGER.error("Match history cannot be recorded: service unavailable for gameId={}", gameId);
            } else {
                try {
                    GameRoom room = roomService.getRoomByGameId(gameId);
                    if (room == null) {
                        LOGGER.error("Match history cannot be recorded: room not found for gameId={}", gameId);
                    } else {
                        LOGGER.info("Room found for finished match: gameId={}, roomCode={}, players={}",
                                gameId, room.roomCode(), room.players().size());
                        LOGGER.info("Calling recordMatch: gameId={}", gameId);
                        matchHistoryService.recordMatch(room, session);
                        session.markHistoryRecorded();
                        LOGGER.info("recordMatch completed successfully; history recorded or already present: gameId={}", gameId);
                    }
                } catch (Exception exception) {
                    LOGGER.error("Match history recording failed: gameId={}, winnerPlayerId={}; session remains eligible for retry",
                            gameId, session.getWinnerPlayerId(), exception);
                }
            }
        }
        var snapshot = GameSnapshotFactory.createGameStateResult(gameId, session);
        coordinator.publishAfterSuccess(() -> eventPublisher.publishGameState(snapshot));
    }

    private void requireCurrentRound(GameSession session, Integer expectedRound) {
        if (expectedRound != null && expectedRound != session.getRound()) {
            throw new IllegalStateException("The round changed. Refresh the game snapshot before retrying.");
        }
    }

}
