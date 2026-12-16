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
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.RoundResolution;
import com.groupd.roborally.room.model.RoomStatus;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import com.groupd.roborally.game.model.InteractiveChoiceDeadline;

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
            requireNotPaused(session);
            requireCurrentRound(session, request.expectedRound());
            requireProgrammingOpen(session);
            int roundBefore = session.getRound();
            gameEngine.submitRegisters(session, playerId, request.registers());
            session.clearAutoProgram(playerId);
            updateProgrammingDeadline(gameId, session, roundBefore);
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
    public void updateProgramDraft(UUID gameId, String playerId, List<CardType> registers, Integer expectedRound) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, expectedRound);
            requireProgrammingOpen(session);
            if (registers == null) throw new IllegalArgumentException("A draft is required.");
            List<Card> draft = registers.stream().map(type -> type == null ? null : Card.of(type)).toList();
            session.setProgramDraft(playerId, draft);
            publishChangedState(gameId, session);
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
            requireNotPausedOrVoting(session);
            requireCurrentRound(session, expectedRound);
            int roundBefore = session.getRound();
            InteractiveChoiceDeadline deadline = session.getChoiceDeadline();
            if (session.getChoicePresentationId() != null && deadline == null) {
                throw new IllegalStateException("The choice is not available yet.");
            }
            if (expectedDeadline != null && (deadline == null || !deadline.expiresAt().equals(expectedDeadline))) {
                throw new IllegalStateException("This choice is no longer active.");
            }
            if (deadline != null && deadline.playerId().equals(playerId) && deadline.hasExpired(Instant.now())) {
                throw new IllegalStateException("The choice deadline has expired.");
            }
            session.setTimedOutChoicePlayerId(null);
            gameEngine.chooseAction(session, playerId, choice);
            session.setChoicePresentationId(null);
            session.setChoiceDeadline(null);
            persistRoundTransition(gameId, session, roundBefore);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void chooseRebootDirection(UUID gameId, String playerId, Direction direction, Integer expectedRound) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireNotPausedOrVoting(session);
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
                if (session.tickPauseTimers(disconnectedPlayers(gameId), Instant.now())) {
                    rescheduleProgrammingAfterResume(gameId, session);
                }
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
            boolean withheld = !session.isOver() && session.getPlayerMat(playerId).isWatchingActivation();
            boolean needsHand = !withheld && !session.getPlayerMat(playerId).isLockedIn()
                    && session.getPlayerMat(playerId).getCurrentHand().isEmpty();
            var hand = withheld ? List.<Card>of() : gameEngine.dealHand(session, playerId);
            if (needsHand) {
                saveDealtHandSnapshot(gameId, session);
                publishChangedState(gameId, session);
            }
            return GameSnapshotFactory.createPlayerHandResult(playerId, session.getPlayerMat(playerId), hand, session);
        });
    }

    @Override
    public void finishActivation(UUID gameId, String playerId, int round) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireCurrentRound(session, round);
            session.getPlayerMat(playerId).finishWatchingActivation();
            if (session.applyPendingPause(disconnectedPlayers(gameId), Instant.now())) {
                publishChangedState(gameId, session);
            }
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
            requireNotPaused(session);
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
            if (!session.isOver() && !playerMat.isLockedIn() && !playerMat.isWatchingActivation()
                    && playerMat.getCurrentHand().isEmpty()) {
                gameEngine.dealHand(session, playerId);
                saveDealtHandSnapshot(gameId, session);
                publishChangedState(gameId, session);
            }
            var hand = GameSnapshotFactory.createPlayerHandResult(playerId, playerMat,
                    playerMat.isLockedIn() ? List.of() : playerMat.getCurrentHand(), session);
            return new GameRecoveryResultResponse(
                    GameSnapshotFactory.createGameStateResult(gameId, session, disconnectedPlayers(gameId)),
                    hand);
        });
    }

    private void publishChangedState(UUID gameId, GameSession session) {
        List<String> disconnected = disconnectedPlayers(gameId);
        session.applyPendingPause(disconnected, Instant.now());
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
        var snapshot = GameSnapshotFactory.createGameStateResult(gameId, session, disconnected);
        coordinator.publishAfterSuccess(() -> eventPublisher.publishGameState(snapshot));
    }

    private void requireProgrammingOpen(GameSession session) {
        requireNotPaused(session);
        if (session.isPausePending()) {
            throw new IllegalStateException("Programming will open after the scheduled pause.");
        }
        Instant deadline = session.getProgrammingDeadline();
        if (deadline != null && !Instant.now().isBefore(deadline)) {
            throw new IllegalStateException("Programming time has expired.");
        }
    }

    private void rescheduleProgrammingAfterResume(UUID gameId, GameSession session) {
        Instant deadline = session.getProgrammingDeadline();
        if (deadline == null || session.isPauseBlockingTimers()) return;
        int round = session.getRound();
        long delay = Math.max(0, Duration.between(Instant.now(), deadline).toMillis());
        choiceScheduler.schedule(() -> expireProgramming(gameId, session, round, deadline), delay, TimeUnit.MILLISECONDS);
    }

    private void updateProgrammingDeadline(UUID gameId, GameSession session, int submittedRound) {
        if (session.getRound() != submittedRound || session.getActiveRound() != null || session.isOver()) {
            session.setProgrammingDeadline(null);
            return;
        }
        if (session.isPauseBlockingTimers() || session.getProgrammingDeadline() != null) return;
        Instant deadline = Instant.now().plusSeconds(30);
        session.setProgrammingDeadline(deadline);
        choiceScheduler.schedule(() -> expireProgramming(gameId, session, submittedRound, deadline), 30, TimeUnit.SECONDS);
    }

    private void expireProgramming(UUID gameId, GameSession expectedSession, int expectedRound, Instant deadline) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session != expectedSession || session.isPauseBlockingTimers() || session.getRound() != expectedRound || session.isOver()
                    || session.getActiveRound() != null || !deadline.equals(session.getProgrammingDeadline())) return;
            if (Instant.now().isBefore(deadline)) {
                long delay = Math.max(1, Duration.between(Instant.now(), deadline).toMillis());
                choiceScheduler.schedule(() -> expireProgramming(gameId, expectedSession, expectedRound, deadline), delay, TimeUnit.MILLISECONDS);
                return;
            }
            session.setProgrammingDeadline(null);
            gameEngine.completeUnsubmittedPrograms(session);
            persistRoundTransition(gameId, session, expectedRound);
            publishChangedState(gameId, session);
        });
    }

    /** A bounded fallback prevents an unreachable client from stalling the match forever. */
    private static final long CHOICE_PRESENTATION_FALLBACK_SECONDS = 120;

    private void updateChoiceDeadline(UUID gameId, GameSession session) {
        if (session.isPauseBlockingTimers()) return;
        RoundResolution round = session.getActiveRound();
        var robot = round == null ? null : round.getCurrentRobot();
        if (robot == null || !round.isWaitingForCardChoice(robot)) {
            session.setChoiceDeadline(null);
            session.setChoicePresentationId(null);
            return;
        }
        InteractiveChoiceDeadline current = session.getChoiceDeadline();
        if (current != null) {
            long delay = Math.max(1, Duration.between(Instant.now(), current.expiresAt()).toMillis());
            choiceScheduler.schedule(() -> expireChoice(gameId, session, round, current), delay, TimeUnit.MILLISECONDS);
            return;
        }
        if (session.getChoicePresentationId() == null) {
            UUID id = UUID.randomUUID();
            session.setChoicePresentationId(id);
            choiceScheduler.schedule(() -> fallbackChoiceTimer(gameId, session, id),
                    CHOICE_PRESENTATION_FALLBACK_SECONDS, TimeUnit.SECONDS);
        }
    }

    @Override
    public void startChoiceTimer(UUID gameId, String playerId, UUID presentationId) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            requireNotPausedOrVoting(session);
            RoundResolution round = session.getActiveRound();
            var robot = round == null ? null : round.getCurrentRobot();
            if (robot == null || !robot.getPlayerId().equals(playerId) || !round.isWaitingForCardChoice(robot)
                    || !presentationId.equals(session.getChoicePresentationId())) {
                throw new IllegalStateException("This choice is no longer active.");
            }
            if (session.getChoiceDeadline() != null) return;
            session.setChoiceDeadline(InteractiveChoiceDeadline.start(playerId, round.getNextRegister(), Instant.now()));
            publishChangedState(gameId, session);
        });
    }

    private void fallbackChoiceTimer(UUID gameId, GameSession expectedSession, UUID presentationId) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session != expectedSession || !presentationId.equals(session.getChoicePresentationId())
                    || session.getChoiceDeadline() != null || session.isOver()) return;
            if (session.isPauseBlockingTimers()) {
                choiceScheduler.schedule(() -> fallbackChoiceTimer(gameId, expectedSession, presentationId), 2, TimeUnit.SECONDS);
                return;
            }
            RoundResolution round = session.getActiveRound();
            var robot = round == null ? null : round.getCurrentRobot();
            if (robot == null || !round.isWaitingForCardChoice(robot)) return;
            session.setChoiceDeadline(InteractiveChoiceDeadline.start(robot.getPlayerId(), round.getNextRegister(), Instant.now()));
            publishChangedState(gameId, session);
        });
    }

    private void expireChoice(UUID gameId, GameSession expectedSession, RoundResolution expectedRound,
            InteractiveChoiceDeadline deadline) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session != expectedSession || session.isPauseBlockingTimers() || session.getActiveRound() != expectedRound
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
            session.setChoicePresentationId(null);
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

    private void requireNotPaused(GameSession session) {
        if (session.isPaused()) {
            throw new IllegalStateException("The game is currently paused.");
        }
    }

    private void requireNotPausedOrVoting(GameSession session) {
        requireNotPaused(session);
        if (session.isPauseVoteOpen()) {
            throw new IllegalStateException("A pause vote is currently open.");
        }
    }

    @Override
    public void requestPause(UUID gameId, String playerId) {
        requestPause(gameId, playerId, null);
    }

    @Override
    public void requestPause(UUID gameId, String playerId, Instant resumeAt) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            Instant now = Instant.now();
            session.requestPause(playerId, disconnectedPlayers(gameId), now, resumeAt);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void castPauseVote(UUID gameId, String playerId, boolean approve) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            session.castPauseVote(playerId, approve, disconnectedPlayers(gameId), Instant.now());
            rescheduleProgrammingAfterResume(gameId, session);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void setResumeReady(UUID gameId, String playerId, boolean ready) {
        coordinator.execute(gameId, () -> {
            GameSession session = getOrCreateSession(gameId, playerId);
            session.setResumeReady(playerId, ready, disconnectedPlayers(gameId), Instant.now());
            rescheduleProgrammingAfterResume(gameId, session);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void prolongPause(UUID gameId, String hostPlayerId, Instant newResumeAt) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomService.getRoom(gameId, hostPlayerId);
            if (!room.hostPlayerId().equals(hostPlayerId)) {
                throw new IllegalStateException("Only the host can prolong the pause.");
            }
            GameSession session = getOrCreateSession(gameId, hostPlayerId);
            session.prolongPause(newResumeAt, Instant.now());
            publishChangedState(gameId, session);
        });
    }

    @Override
    public void resumePauseEarly(UUID gameId, String hostPlayerId) {
        coordinator.execute(gameId, () -> {
            GameRoom room = roomService.getRoom(gameId, hostPlayerId);
            if (!room.hostPlayerId().equals(hostPlayerId)) {
                throw new IllegalStateException("Only the host can resume the game early.");
            }
            GameSession session = getOrCreateSession(gameId, hostPlayerId);
            if (!session.isPaused()) {
                throw new IllegalStateException("The game is not currently paused.");
            }
            Set<String> disconnected = Set.copyOf(disconnectedPlayers(gameId));
            Set<String> allPlayers = Set.copyOf(session.getRobots().keySet());

            Set<String> present = new LinkedHashSet<>();
            present.add(hostPlayerId);
            if (!disconnected.isEmpty()) {
                for (String pid : allPlayers) {
                    if (!disconnected.contains(pid)) {
                        present.add(pid);
                    }
                }
            } else {
                present.addAll(session.getPauseState().getResumeReadyPlayerIds());
            }

            int minPlayers = room.training() ? 1 : GameRoom.MIN_PLAYERS;
            if (present.size() < minPlayers) {
                throw new IllegalStateException("At least 2 players must have rejoined to resume early.");
            }

            List<String> absent = allPlayers.stream().filter(pid -> !present.contains(pid)).toList();
            int roundBefore = session.getRound();
            for (String absentId : absent) {
                roomService.kickAbsentPlayer(gameId, absentId, KickReason.INACTIVE);
                gameEngine.removePlayer(session, absentId);
            }
            session.resumeFromPause(Instant.now());
            rescheduleProgrammingAfterResume(gameId, session);
            persistRoundTransition(gameId, session, roundBefore);
            publishChangedState(gameId, session);
        });
    }

    @Override
    public ActiveGameStatus getActiveGameStatus(UUID gameId) {
        return coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session == null) {
                return ActiveGameStatus.NOT_STARTED;
            }
            Instant pauseEndsAt = session.isPaused() && session.getPauseState() != null
                    ? session.getPauseState().getPauseEndsAt()
                    : null;
            return new ActiveGameStatus(session.isOver(), session.isPaused(), pauseEndsAt);
        });
    }

    @Override
    public void tickPauseTimers(UUID gameId) {
        tickPauseTimers(gameId, Instant.now());
    }

    void tickPauseTimers(UUID gameId, Instant now) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session == null || session.isOver()) {
                return;
            }
            List<String> disconnected = disconnectedPlayers(gameId);
            if (session.isPauseScheduleExpired(now)) {
                GameRoom room = roomService.getRoomByGameId(gameId);
                Set<String> disconnectedSet = Set.copyOf(disconnected);
                List<String> allPlayers = List.copyOf(session.getRobots().keySet());
                List<String> present = allPlayers.stream()
                        .filter(pid -> !disconnectedSet.contains(pid))
                        .toList();
                int minPlayers = (room != null && room.training()) ? 1 : GameRoom.MIN_PLAYERS;
                if (present.size() < minPlayers) {
                    roomService.deleteRoom(gameId);
                    endGame(gameId);
                    return;
                }
                List<String> absent = allPlayers.stream()
                        .filter(disconnectedSet::contains)
                        .toList();
                int roundBefore = session.getRound();
                for (String absentId : absent) {
                    roomService.kickAbsentPlayer(gameId, absentId, KickReason.INACTIVE);
                    gameEngine.removePlayer(session, absentId);
                }
                session.resumeFromPause(now);
                rescheduleProgrammingAfterResume(gameId, session);
                persistRoundTransition(gameId, session, roundBefore);
                publishChangedState(gameId, session);
                return;
            }
            if (session.tickPauseTimers(disconnected, now)) {
                rescheduleProgrammingAfterResume(gameId, session);
                publishChangedState(gameId, session);
            }
        });
    }

    @Override
    public void handleDisconnectedPlayerTimeout(UUID gameId, String playerId) {
        coordinator.execute(gameId, () -> {
            GameSession session = sessionRepository.find(gameId);
            if (session == null || session.isOver() || !session.getRobots().containsKey(playerId)) {
                return;
            }
            boolean pauseChanged = session.tickPauseTimers(disconnectedPlayers(gameId), Instant.now());
            if (pauseChanged) rescheduleProgrammingAfterResume(gameId, session);
            if (session.isPauseBlockingTimers()) {
                if (pauseChanged) {
                    publishChangedState(gameId, session);
                }
                return;
            }
            int roundBefore = session.getRound();
            boolean changed = pauseChanged;

            RoundResolution activeRound = session.getActiveRound();
            if (activeRound != null) {
                var robot = session.getRobots().get(playerId);
                if (robot != null && activeRound.isWaitingForRebootDirection(robot)) {
                    gameEngine.chooseRebootDirection(session, playerId, Direction.NORTH);
                    changed = true;
                } else if (robot != null && activeRound.isWaitingForCardChoice(robot) && session.getChoiceDeadline() == null) {
                    // A disconnected player cannot acknowledge the prompt. Start the same
                    // server-owned countdown instead of resolving the choice immediately.
                    session.setChoiceDeadline(InteractiveChoiceDeadline.start(playerId, activeRound.getNextRegister(), Instant.now()));
                    changed = true;
                }
            }

            if (changed) {
                persistRoundTransition(gameId, session, roundBefore);
                publishChangedState(gameId, session);
            }
        });
    }

}
