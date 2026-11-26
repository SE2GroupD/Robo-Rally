package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.dto.response.GameRecoveryResultResponse;
import com.groupd.roborally.game.repository.GameSessionRepository;
import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.room.service.RoomService;
import com.groupd.roborally.room.service.RoomCoordinator;
import com.groupd.roborally.room.service.PublicRoomService;

import com.groupd.roborally.game.service.engine.GameEngine;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.RoundResolution;
import com.groupd.roborally.room.model.RoomStatus;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.time.Instant;
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import com.groupd.roborally.game.model.InteractiveChoiceDeadline;
import java.util.UUID;

@Service
public class GameApplicationService implements GameService {

    private static final Logger LOGGER = LoggerFactory.getLogger(GameApplicationService.class);

    private final java.util.concurrent.ScheduledExecutorService choiceScheduler = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread thread = new Thread(r, "interactive-choice-timer");
        thread.setDaemon(true);
        return thread;
    });
    private final RoomService roomService;
    private final GameEngine gameEngine;
    private final GameSessionRepository sessionRepository;
    private final GameEventPublisher eventPublisher;
    private final RoomCoordinator coordinator;
    private final MatchHistoryService matchHistoryService;
    private final GameSnapshotService snapshotService;
    private final PlayerPresenceService presenceService;
    private final PublicRoomService publicRoomService;

    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
            GameSessionRepository sessionRepository, GameEngine gameEngine, RoomCoordinator coordinator) {
        this(roomService, eventPublisher, sessionRepository, gameEngine, coordinator, null, null, null);
    }

    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
            GameSessionRepository sessionRepository, GameEngine gameEngine,
            RoomCoordinator coordinator,
            MatchHistoryService matchHistoryService, GameSnapshotService snapshotService) {
        this(roomService, eventPublisher, sessionRepository, gameEngine, coordinator,
                matchHistoryService, snapshotService, null);
    }

    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
            GameSessionRepository sessionRepository, GameEngine gameEngine,
            RoomCoordinator coordinator,
            MatchHistoryService matchHistoryService, GameSnapshotService snapshotService,
            PlayerPresenceService presenceService) {
        this(roomService, eventPublisher, sessionRepository, gameEngine, coordinator,
                matchHistoryService, snapshotService, presenceService, null);
    }

    @Autowired
    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
            GameSessionRepository sessionRepository, GameEngine gameEngine,
            RoomCoordinator coordinator,
            MatchHistoryService matchHistoryService, GameSnapshotService snapshotService,
            PlayerPresenceService presenceService, PublicRoomService publicRoomService) {
        this.roomService = roomService;
        this.eventPublisher = eventPublisher;
        this.sessionRepository = sessionRepository;
        this.gameEngine = gameEngine;
        this.coordinator = coordinator;
        this.matchHistoryService = matchHistoryService;
        this.snapshotService = snapshotService;
        this.presenceService = presenceService;
        this.publicRoomService = publicRoomService;
    }

    @jakarta.annotation.PreDestroy
    public void stopChoiceScheduler() {
        choiceScheduler.shutdownNow();
    }

    private List<String> disconnectedPlayers(UUID gameId) {
        return presenceService == null ? List.of() : presenceService.getDisconnectedPlayers(gameId);
    }

    private GameSession getOrCreateSession(UUID gameId, String playerId) {
        GameRoom room = roomService.getRoom(gameId, playerId);
        if (room.status() != RoomStatus.STARTED) {
            throw new IllegalStateException("The game has not started yet.");
        }
        if (presenceService != null) {
            presenceService.recordActivity(gameId, playerId);
        }
        return sessionRepository.getOrCreate(gameId, () -> {
            if (snapshotService != null) {
                var snapshotOpt = snapshotService.loadSnapshot(gameId);
                if (snapshotOpt.isPresent()) {
                    GameMap board = roomService.createGameMap(room);

                    GameSession restoredSession =
                            snapshotService.restoreSession(snapshotOpt.get(), board);

                    restoredSession.initializeParticipants(room.players());

                    return restoredSession;
                }
            }
            return createSession(room);
        });
    }

    private GameSession createSession(GameRoom room) {
        GameMap board = roomService.createGameMap(room);
        List<Position> spawns = board.getSpawnPositions();
        if (room.players().size() > spawns.size()) {
            throw new IllegalStateException("Too many players for this board (max " + spawns.size() + ").");
        }
        GameSession session = new GameSession(board);
        session.initializeParticipants(room.players());

        for (int i = 0; i < room.players().size(); i++) {
            var player = room.players().get(i);
            Position spawn = player.startPosition() == null ? spawns.get(i) : player.startPosition();
            session.addPlayer(player.playerId(), spawn, Direction.EAST,
                    room.wormInStartingDecks(), room.trojanHorseInStartingDecks());
        }
        if (snapshotService != null) {
            snapshotService.saveSnapshot(room, session);
        }
        return session;
    }

    private void persistRoundTransition(UUID gameId, GameSession session, int roundBefore) {
        if (snapshotService == null) {
            return;
        }
        if (session.isOver()) {
            return;
        }
        if (session.getRound() > roundBefore && session.getActiveRound() == null) {
            GameRoom room = roomService.getRoomByGameId(gameId);
            if (room != null) {
                snapshotService.saveSnapshot(room, session);
            }
        }
    }

    private void saveDealtHandSnapshot(UUID gameId, GameSession session) {
        if (snapshotService == null || session.isOver() || session.getActiveRound() != null) {
            return;
        }
        GameRoom room = roomService.getRoomByGameId(gameId);
        if (room != null) {
            snapshotService.saveSnapshot(room, session);
        }
    }

    @Override
    public void submitPlayerRegisters(UUID gameId, String playerId, ProgramSubmission request) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, request.expectedRound());
            int roundBefore = session.getRound();
            gameEngine.submitRegisters(session, playerId, request.registers());
            session.setTimedOutChoicePlayerId(null);
            persistRoundTransition(gameId, session, roundBefore);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void updateRegisterProgress(UUID gameId, String playerId, int filledRegisters, Integer expectedRound) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, expectedRound);
            if (session.isOver() || session.getActiveRound() != null) {
                throw new IllegalStateException("Programming is closed right now.");
            }
            if (session.getPlayerMat(playerId).isLockedIn()) {
                return; // Already submitted: the count is 5 and cannot change.
            }
            int before = session.getRegisterProgress(playerId);
            session.setRegisterProgress(playerId, filledRegisters);
            if (session.getRegisterProgress(playerId) != before) {
                publishChangedState(gameId, session);
            }
        });
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice) {
        chooseAction(gameId, playerId, choice, null);
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice, Integer expectedRound) {
        chooseAction(gameId, playerId, choice, expectedRound, null);
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice, Integer expectedRound, Instant expectedDeadline) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, expectedRound);
            int roundBefore = session.getRound();
            InteractiveChoiceDeadline deadline = session.getChoiceDeadline();
            if (expectedDeadline != null && (deadline == null || !deadline.expiresAt().equals(expectedDeadline))) {
                throw new IllegalStateException("This choice is no longer active.");
            }
            if (deadline != null && deadline.playerId().equals(playerId) && deadline.hasExpired(Instant.now())) {
                throw new IllegalStateException("The choice deadline has expired.");
            }
            session.setTimedOutChoicePlayerId(null);
            gameEngine.chooseAction(session, playerId, choice);
            persistRoundTransition(gameId, session, roundBefore);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void chooseRebootDirection(UUID gameId, String playerId, Direction direction, Integer expectedRound) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, expectedRound);
            int roundBefore = session.getRound();
            gameEngine.chooseRebootDirection(session, playerId, direction);
            persistRoundTransition(gameId, session, roundBefore);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void ensureSessionStarted(UUID gameId, String playerId) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomService.getRoom(gameId, playerId);

            if (room.status() == RoomStatus.STARTED) {
                getOrCreateSession(gameId, playerId);
            }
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
                int roundBefore = session.getRound();
                gameEngine.removePlayer(session, playerId);
                persistRoundTransition(gameId, session, roundBefore);
                publishChangedState(gameId, session);
            }
        });
    }

    @Override
    public void endGame(UUID gameId) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomService.getRoomByGameId(gameId);
            GameSession session = sessionRepository.find(gameId);

            if (room != null && room.status() == RoomStatus.STARTED) {

                if (session == null) {
                    session = getOrCreateSession(
                        gameId,
                        room.hostPlayerId()
                    );
                }

                if (!session.isOver()) {
                    session.stop();
                }

                if (!session.isHistoryRecorded()
                        && matchHistoryService != null) {

                    matchHistoryService.recordMatch(room, session);
                    session.markHistoryRecorded();
                }
            }

            sessionRepository.remove(gameId);

            if (snapshotService != null) {
                snapshotService.deleteSnapshot(gameId);
            }

            if (presenceService != null) {
                presenceService.clearGame(gameId);
            }
        });
    }

    @Override
    public PlayerHandResultResponse getPlayerHand(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            boolean needsHand = !session.getPlayerMat(playerId).isLockedIn()
                    && session.getPlayerMat(playerId).getCurrentHand().isEmpty();
            var hand = gameEngine.dealHand(session, playerId);
            if (needsHand) {
                saveDealtHandSnapshot(gameId, session);
                publishChangedState(gameId, session);
            }
            return GameSnapshotFactory.createPlayerHandResult(playerId, session.getPlayerMat(playerId), hand);
        });
    }

    @Override
    public GameStateResultResponse getGameState(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            return GameSnapshotFactory.createGameStateResult(gameId, session, disconnectedPlayers(gameId));
        });
    }

    /**
     * Nobody has opened the game yet: remember now that the race cannot go on with
     * the players left.
     */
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
                saveDealtHandSnapshot(gameId, session);
                publishChangedState(gameId, session);
            }
            var hand = GameSnapshotFactory.createPlayerHandResult(playerId, playerMat,
                    playerMat.isLockedIn() ? List.of() : playerMat.getCurrentHand());
            return new GameRecoveryResultResponse(
                    GameSnapshotFactory.createGameStateResult(gameId, session, disconnectedPlayers(gameId)),
                    hand);
        });
    }

    private void publishChangedState(UUID gameId, GameSession session) {
        updateChoiceDeadline(gameId, session);
        session.advanceRevision();

        if (session.isOver() && publicRoomService != null) {
            GameRoom room = roomService.getRoomByGameId(gameId);
            if (room != null) publicRoomService.finishRoom(room);
        }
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

                        if (snapshotService != null) {
                            snapshotService.deleteSnapshot(gameId);
                        }
                        LOGGER.info(
                                "recordMatch completed successfully; history recorded or already present: gameId={}",
                                gameId);
                    }
                } catch (Exception exception) {
                    LOGGER.error(
                            "Match history recording failed: gameId={}, winnerPlayerId={}; session remains eligible for retry",
                            gameId, session.getWinnerPlayerId(), exception);
                }
            }
        }
        var snapshot = GameSnapshotFactory.createGameStateResult(gameId, session, disconnectedPlayers(gameId));
        coordinator.publishAfterSuccess(() -> eventPublisher.publishGameState(snapshot));
    }

    private void updateChoiceDeadline(UUID gameId, GameSession session) {
        RoundResolution round = session.getActiveRound();
        var robot = round == null ? null : round.getCurrentRobot();
        if (robot == null || !round.isWaitingForCardChoice(robot)) {
            session.setChoiceDeadline(null);
            return;
        }
        InteractiveChoiceDeadline current = session.getChoiceDeadline();
        if (current != null && current.playerId().equals(robot.getPlayerId())
                && current.registerNumber() == round.getNextRegister()) return;
        var deadline = InteractiveChoiceDeadline.start(robot.getPlayerId(), round.getNextRegister(), Instant.now());
        session.setChoiceDeadline(deadline);
        choiceScheduler.schedule(() -> expireChoice(gameId, session, round, deadline),
                InteractiveChoiceDeadline.CHOICE_DURATION.toMillis(), TimeUnit.MILLISECONDS);
    }

    private void expireChoice(UUID gameId, GameSession expectedSession, RoundResolution expectedRound,
            InteractiveChoiceDeadline deadline) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session != expectedSession || session.getActiveRound() != expectedRound
                    || session.getChoiceDeadline() != deadline) return;
            if (!deadline.hasExpired(Instant.now())) {
                long delay = Math.max(1, Duration.between(Instant.now(), deadline.expiresAt()).toMillis());
                choiceScheduler.schedule(() -> expireChoice(gameId, expectedSession, expectedRound, deadline),
                        delay, TimeUnit.MILLISECONDS);
                return;
            }
            var robot = session.getRobots().get(deadline.playerId());
            if (robot == null || !expectedRound.isWaitingForCardChoice(robot)) return;
            Card card = expectedRound.getCardAwaitingChoice(robot);
            Card choice = RoundResolution.CHOICES.get(card).getFirst();
            int roundBefore = session.getRound();
            session.setChoiceDeadline(null);
            session.setTimedOutChoicePlayerId(deadline.playerId());
            session.setTimedOutChoiceCard(choice.type());
            gameEngine.chooseAction(session, deadline.playerId(), choice.type());
            persistRoundTransition(gameId, session, roundBefore);
            publishChangedState(gameId, session);
        });
    }

    private void requireCurrentRound(GameSession session, Integer expectedRound) {
        if (expectedRound != null && expectedRound != session.getRound()) {
            throw new IllegalStateException("The round changed. Refresh the game snapshot before retrying.");
        }
    }

    @Override
    public void handleDisconnectedPlayerTimeout(UUID gameId, String playerId) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session == null || session.isOver() || !session.getRobots().containsKey(playerId)) {
                return;
            }
            int roundBefore = session.getRound();
            boolean changed = false;

            RoundResolution activeRound = session.getActiveRound();
            if (activeRound == null) {
                PlayerMat mat = session.getPlayerMat(playerId);
                if (!mat.isLockedIn()) {
                    List<Card> hand = gameEngine.dealHand(session, playerId);
                    List<CardType> autoRegisters = hand.stream()
                            .limit(PlayerMat.REGISTER_COUNT)
                            .map(Card::type)
                            .toList();
                    if (autoRegisters.size() == PlayerMat.REGISTER_COUNT) {
                        gameEngine.submitRegisters(session, playerId, autoRegisters);
                        changed = true;
                    }
                }
            } else {
                var robot = session.getRobots().get(playerId);
                if (robot != null && activeRound.isWaitingForRebootDirection(robot)) {
                    gameEngine.chooseRebootDirection(session, playerId, Direction.NORTH);
                    changed = true;
                } else if (robot != null && activeRound.isWaitingForCardChoice(robot) && session.getChoiceDeadline() == null) {
                    Card card = activeRound.getCardAwaitingChoice(robot);
                    List<Card> options = RoundResolution.CHOICES.get(card);
                    if (options != null && !options.isEmpty()) {
                        gameEngine.chooseAction(session, playerId, options.getFirst().type());
                        changed = true;
                    }
                }
            }

            if (changed) {
                persistRoundTransition(gameId, session, roundBefore);
                publishChangedState(gameId, session);
            }
        });
    }

}
