package com.example.demo.game.application;

import com.example.demo.room.application.RoomService;

import com.example.demo.game.api.ReplayMapper;
import com.example.demo.game.api.BoardStateDto;
import com.example.demo.game.api.CheckpointProgressDto;
import com.example.demo.game.api.PlayerHandDto;
import com.example.demo.game.api.ProgramRegisterDto;
import com.example.demo.game.api.PendingChoiceDto;
import com.example.demo.game.domain.PhaseReplay;
import com.example.demo.game.domain.RegisterReplay;
import com.example.demo.game.domain.RobotSnapshot;
import com.example.demo.game.domain.RobotActionSnapshot;
import com.example.demo.game.domain.RoundReplay;
import com.example.demo.game.api.WinnerDto;
import com.example.demo.game.domain.GameBoard;
import com.example.demo.game.domain.GameSession;
import com.example.demo.game.domain.MovementResolver;
import com.example.demo.game.domain.ProgrammingDeck;
import com.example.demo.game.domain.RoundResolution;
import com.example.demo.game.domain.CardType;
import com.example.demo.game.domain.Direction;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.game.domain.Position;
import com.example.demo.game.domain.ResolutionPhase;
import com.example.demo.room.domain.RoomStatus;
import com.example.demo.game.api.AntennaDto;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class GameServiceImpl implements GameService {

    private static final int HAND_SIZE = 9;

    private final RoomService roomService;
    private final MovementResolver movementResolver = new MovementResolver();
    private final Map<UUID, GameSession> sessions = new ConcurrentHashMap<>();

    private final GameEventPublisher eventPublisher;

    public GameServiceImpl(RoomService roomService, GameEventPublisher eventPublisher) {
        this.roomService = roomService;
        this.eventPublisher = eventPublisher;
    }

    /**
     * Verifies the caller is in the room (404/403 from RoomService), that the
     * room has started, and lazily creates the session from the room's players.
     */
    private GameSession sessionFor(UUID gameId, String playerId) {
        GameRoom room = roomService.getRoom(gameId, playerId);
        if (room.status() != RoomStatus.STARTED) {
            throw new IllegalStateException("The game has not started yet.");
        }
        return sessions.computeIfAbsent(gameId, id -> createSession(room));
    }

    private GameSession createSession(GameRoom room) {
        GameBoard board = roomService.boardFor(room);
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
    public PlayerHandDto getPlayerHand(UUID gameId, String playerId) {
        GameSession session = sessionFor(gameId, playerId);
        synchronized (session) {
            if (session.isOver()) {
                throw new IllegalStateException("The match is already complete.");
            }
            ProgrammingDeck deck = session.getDeck(playerId);
            List<CardType> hand;
            if (deck.isLockedIn()) {
                hand = new ArrayList<>();
            } else if (deck.getCurrentHand().isEmpty()) {
                hand = deck.drawCards(HAND_SIZE);
            } else {
                hand = new ArrayList<>(deck.getCurrentHand());
            }
            return new PlayerHandDto(
                    playerId,
                    hand,
                    deck.getDrawPileSize(),
                    deck.getDiscardPileSize(),
                    new ArrayList<>(deck.getLockedRegisters()),
                    deck.isLockedIn());
        }
    }

    @Override
    public void submitPlayerRegisters(UUID gameId, String playerId, ProgramRegisterDto request) {
        GameSession session = sessionFor(gameId, playerId);
        List<CardType> registers = new ArrayList<>(request.registers());
        if (registers.size() != 5 || registers.contains(null)) {
            throw new IllegalArgumentException("Exactly 5 non-null registers are required.");
        }
        synchronized (session) {
            if (session.isOver()) {
                throw new IllegalStateException("The match is already complete.");
            }
            ProgrammingDeck deck = session.getDeck(playerId);
            if (deck.isLockedIn()) {
                throw new IllegalStateException("Registers are already locked in for this round.");
            }
            if (deck.getCurrentHand().isEmpty()) {
                throw new IllegalStateException("No hand has been dealt yet.");
            }
            deck.discardRemainingHand(registers); // validates against the hand, throws if invalid
            session.submitRegisters(playerId, registers);
            if (session.allPlayersHaveSubmitted()) {
                startRound(session);
            }
        }
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice) {
        GameSession session = sessionFor(gameId, playerId);
        synchronized (session) {
            RoundResolution round = session.getActiveRound();
            if (round == null) {
                throw new IllegalStateException("There is no choice to make right now.");
            }
            round.choose(session.getRobots().get(playerId), choice);
            continueRound(session);
        }
    }

    /** Must be called while holding the session lock. */
    private void startRound(GameSession session) {
        RoundResolution round = new RoundResolution(session.buildResolutionInput());
        session.startResolution(round, new RoundReplay(session.getRound(), robotStates(session), List.of()));
        continueRound(session);
    }

    /**
     * Resolves registers until the round ends or stops for a choice, adding the
     * new steps to the replay. Must be called while holding the session lock.
     */
    private void continueRound(GameSession session) {
        RoundResolution round = session.getActiveRound();
        RoundReplay soFar = session.getLastResolution();
        Map<Integer, List<PhaseReplay>> phasesByRegister = new TreeMap<>();
        AtomicReference<List<RobotSnapshot>> previous = new AtomicReference<>(robotStates(session));

        movementResolver.advance(session.getBoard(), round, (registerNumber, phase, cardsPlayed) -> {
            if (phase == ResolutionPhase.GEAR) {
                session.claimCheckpointsForRobots();
            }
            List<RobotSnapshot> now = robotStates(session);
            // Always keep the CARD phase; keep later phases only if something moved or turned.
            if (phase == ResolutionPhase.CARD || !now.equals(previous.get())) {
                List<RobotActionSnapshot> robotSteps = round.getProgrammed().keySet().stream()
                        .map(r -> new RobotActionSnapshot(
                                r.getPlayerId(),
                                cardsPlayed.get(r),
                                r.getPosition().x(),
                                r.getPosition().y(),
                                r.getDirection()))
                        .toList();
                phasesByRegister.computeIfAbsent(registerNumber, k -> new ArrayList<>())
                        .add(new PhaseReplay(phase, robotSteps));
                previous.set(now);
            }
        }, () -> !session.hasWinner());

        List<RegisterReplay> steps = new ArrayList<>(soFar.steps());
        phasesByRegister.forEach((registerNumber, phases) -> steps.add(new RegisterReplay(registerNumber, phases)));
        RoundReplay resolution = new RoundReplay(soFar.round(), soFar.startingRobots(), steps);
        if (!round.isFinished()) {
            session.showResolutionSoFar(resolution);
            return;
        }

        // Played cards go to the discard pile here (prepareForNextRound) - and only here.
        for (String playerId : session.getRobots().keySet()) {
            session.getDeck(playerId).prepareForNextRound();
        }
        session.finishRound(resolution);
    }

    private List<PendingChoiceDto> pendingChoices(GameSession session) {
        RoundResolution round = session.getActiveRound();
        if (round == null) return List.of();
        return round.waitingFor().stream()
                .map(robot -> {
                    CardType card = round.cardToChoose(robot);
                    return new PendingChoiceDto(
                            robot.getPlayerId(),
                            round.getNextRegister(),
                            card,
                            RoundResolution.CHOICES.get(card));
                })
                .toList();
    }

    @Override
    public BoardStateDto getBoardState(UUID gameId, String playerId) {
        GameSession session = sessionFor(gameId, playerId);
        synchronized (session) {
            List<String> lockedIn = session.getRobots().keySet().stream()
                    .filter(id -> session.getDeck(id).isLockedIn())
                    .toList();
            GameBoard board = session.getBoard();
            return new BoardStateDto(
                    gameId,
                    board.getWidth(),
                    board.getHeight(),
                    robotStates(session).stream().map(ReplayMapper::robot).toList(),
                    board.getSpecialTiles(),
                    session.getRound(),
                    lockedIn,
                    checkpointProgress(session),
                    totalCheckpoints(board),
                    winner(session),
                    session.isStopped(),
                    ReplayMapper.toDto(session.getLastResolution()),
                    pendingChoices(session),
                    board.getLayout(),
                    board.getAntenna().map(AntennaDto::from).orElse(null));
        }
    }

    @Override
    public void removePlayer(UUID gameId, String playerId) {
        GameSession session = sessions.get(gameId);
        if (session == null) {
            stopIfTooFewPlayers(gameId);
            return;
        }
        synchronized (session) {
            session.removePlayer(playerId);
            // A race needs at least 2 robots; otherwise the leaver may have been the only one we were waiting for.
            if (session.isOver()) {
                return;
            }
            if (session.getRobots().size() < GameRoom.MIN_PLAYERS) {
                session.stop();
            } else if (session.getActiveRound() != null) {
                continueRound(session);
            } else if (session.allPlayersHaveSubmitted()) {
                startRound(session);
            }
        }
    }

    /** Nobody has opened the game yet: remember now that the race cannot go on with the players left. */
    private void stopIfTooFewPlayers(UUID gameId) {
        GameRoom room = roomService.getRoomByGameId(gameId);
        if (room != null && room.status() == RoomStatus.STARTED && !room.training()
                && room.players().size() < GameRoom.MIN_PLAYERS) {
            GameSession session = createSession(room);
            session.stop();
            sessions.put(gameId, session);
        }
    }

    @Override
    public void endGame(UUID gameId) {
        sessions.remove(gameId);
    }

    private List<RobotSnapshot> robotStates(GameSession session) {
        return session.getRobots().values().stream()
                .map(r -> new RobotSnapshot(r.getPlayerId(), r.getPosition().x(), r.getPosition().y(), r.getDirection()))
                .toList();
    }

    private List<CheckpointProgressDto> checkpointProgress(GameSession session) {
        return session.getRobots().keySet().stream()
                .map(playerId -> new CheckpointProgressDto(
                        playerId,
                        session.getNextCheckpointFor(playerId),
                        session.getCompletedCheckpointsFor(playerId)))
                .toList();
    }

    @Override 
    public void markPlayerReady(String gameId, String playerId, boolean isReady) {
        GameSession session = sessions.get(UUID.fromString(gameId));
        if (session == null) {
            throw new IllegalStateException("Game session not found for gameId: " + gameId);
        }
        synchronized (session) {
            session.setPlayerReady(playerId, isReady);
        }
        eventPublisher.publishPlayerReady(gameId, playerId, isReady);
    }

    private int totalCheckpoints(GameBoard board) {
        return (int) board.getSpecialTiles().stream()
                .map(tile -> tile.checkpointNumber())
                .filter(number -> number != null)
                .distinct()
                .count();
    }

    private WinnerDto winner(GameSession session) {
        return session.getWinnerPlayerId() == null ? null : new WinnerDto(session.getWinnerPlayerId());
    }
}
