package com.example.demo.service;

import com.example.demo.dto.BoardStateDto;
import com.example.demo.dto.PlayerHandDto;
import com.example.demo.dto.ProgramRegisterDto;
import com.example.demo.dto.RobotStateDto;
import com.example.demo.dto.TurnResolutionDto;
import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.GameBoard;
import com.example.demo.model.GameRoom;
import com.example.demo.model.Position;
import com.example.demo.model.ProgrammingDeck;
import com.example.demo.model.ResolutionPhase;
import com.example.demo.model.Robot;
import com.example.demo.model.RoomStatus;
import com.example.demo.service.engine.MovementResolver;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class GameServiceImpl implements GameService {

    private static final int HAND_SIZE = 9;

    private final RoomService roomService;
    private final MovementResolver movementResolver = new MovementResolver();
    private final CheckpointService checkpoints = new CheckpointService();
    private final Map<UUID, ActiveGame> activeGames = new ConcurrentHashMap<>();

    public GameServiceImpl(RoomService roomService) {
        this.roomService = roomService;
    }

    /**
     * Verifies the caller is in the room (404/403 from RoomService), that the
     * room has started, and lazily creates the game from the room's players.
     */
    private ActiveGame activeGameFor(UUID gameId, String playerId) {
        GameRoom room = roomService.getRoom(gameId, playerId);
        if (room.status() != RoomStatus.STARTED) {
            throw new IllegalStateException("The game has not started yet.");
        }
        return activeGames.computeIfAbsent(gameId, id -> createActiveGame(room));
    }

    private ActiveGame createActiveGame(GameRoom room) {
        GameBoard board = roomService.boardFor(room);
        List<Position> spawns = board.getSpawnPositions();
        if (room.players().size() > spawns.size()) {
            throw new IllegalStateException("Too many players for this board (max " + spawns.size() + ").");
        }
        ActiveGame game = new ActiveGame(board);
        for (int i = 0; i < room.players().size(); i++) {
            var player = room.players().get(i);
            Position spawn = player.startPosition() == null ? spawns.get(i) : player.startPosition();
            game.addPlayer(player.playerId(), spawn, Direction.EAST);
        }
        return game;
    }

    @Override
    public PlayerHandDto getPlayerHand(UUID gameId, String playerId) {
        ActiveGame game = activeGameFor(gameId, playerId);
        synchronized (game) {
            if (game.hasWinner()) {
                throw new IllegalStateException("The match is already complete.");
            }
            ProgrammingDeck deck = game.getDeck(playerId);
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
        ActiveGame game = activeGameFor(gameId, playerId);
        List<CardType> registers = new ArrayList<>(request.registers());
        if (registers.size() != 5 || registers.contains(null)) {
            throw new IllegalArgumentException("Exactly 5 non-null registers are required.");
        }
        synchronized (game) {
            if (game.hasWinner()) {
                throw new IllegalStateException("The match is already complete.");
            }
            ProgrammingDeck deck = game.getDeck(playerId);
            if (deck.isLockedIn()) {
                throw new IllegalStateException("Registers are already locked in for this round.");
            }
            if (deck.getCurrentHand().isEmpty()) {
                throw new IllegalStateException("No hand has been dealt yet.");
            }
            deck.discardRemainingHand(registers); // validates against the hand, throws if invalid
            game.submitRegisters(playerId, registers);
            if (game.allPlayersHaveSubmitted()) {
                resolveRound(game);
            }
        }
    }

    /** Must be called while holding the game lock. */
    private void resolveRound(ActiveGame game) {
        List<RobotStateDto> starting = GameDtoMapper.robotStates(game);
        Map<Robot, List<CardType>> input = game.buildResolutionInput();
        RoundReplayRecorder replay = new RoundReplayRecorder(game, List.copyOf(input.keySet()), starting);

        movementResolver.resolveRound(game.getBoard(), input, (registerNumber, phase, cardsPlayed) -> {
            if (phase == ResolutionPhase.GEAR) {
                checkpoints.claimForAll(game);
            }
            replay.record(registerNumber, phase, cardsPlayed);
        }, () -> !game.hasWinner());

        // Played cards go to the discard pile here (prepareForNextRound) - and only here.
        for (String playerId : game.getRobots().keySet()) {
            game.getDeck(playerId).prepareForNextRound();
        }
        game.finishRound(new TurnResolutionDto(game.getRound(), starting, replay.steps()));
    }

    @Override
    public BoardStateDto getBoardState(UUID gameId, String playerId) {
        ActiveGame game = activeGameFor(gameId, playerId);
        synchronized (game) {
            return GameDtoMapper.boardState(gameId, game);
        }
    }

    @Override
    public void removePlayer(UUID gameId, String playerId) {
        ActiveGame game = activeGames.get(gameId);
        if (game == null) return;
        synchronized (game) {
            game.removePlayer(playerId);
            // The leaver may have been the only one we were waiting for.
            if (game.allPlayersHaveSubmitted()) {
                resolveRound(game);
            }
        }
    }

    @Override
    public void endGame(UUID gameId) {
        activeGames.remove(gameId);
    }

    @Override 
    public void markPlayerReady(String gameId, String playerId, boolean isReady) {
        ActiveGame game = activeGames.get(UUID.fromString(gameId));
        if (game == null) {
            throw new IllegalStateException("Game session not found for gameId: " + gameId);
        }
        synchronized (game) {
            game.setPlayerReady(playerId, isReady);
        }
    }
}
