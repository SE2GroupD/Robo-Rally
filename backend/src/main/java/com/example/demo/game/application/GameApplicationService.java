package com.example.demo.game.application;

import com.example.demo.room.application.RoomService;

import com.example.demo.game.domain.GameEngine;
import com.example.demo.game.domain.GameBoard;
import com.example.demo.game.domain.GameSession;
import com.example.demo.game.domain.CardType;
import com.example.demo.game.domain.Direction;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.game.domain.Position;
import com.example.demo.room.domain.RoomStatus;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class GameApplicationService implements GameService {

    private final RoomService roomService;
    private final GameEngine engine;
    private final GameSessionRepository sessions;

    private final GameEventPublisher eventPublisher;

    public GameApplicationService(RoomService roomService, GameEventPublisher eventPublisher,
                                  GameSessionRepository sessions, GameEngine engine) {
        this.roomService = roomService;
        this.eventPublisher = eventPublisher;
        this.sessions = sessions;
        this.engine = engine;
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
        return sessions.getOrCreate(gameId, () -> createSession(room));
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
    public PlayerHandView getPlayerHand(UUID gameId, String playerId) {
        GameSession session = sessionFor(gameId, playerId);
        synchronized (session) {
            var hand = engine.dealHand(session, playerId);
            return GameSnapshotFactory.hand(playerId, session.getDeck(playerId), hand);
        }
    }

    @Override
    public void submitPlayerRegisters(UUID gameId, String playerId, ProgramSubmission request) {
        GameSession session = sessionFor(gameId, playerId);
        synchronized (session) {
            engine.submitRegisters(session, playerId, request.registers());
        }
    }

    @Override
    public void chooseAction(UUID gameId, String playerId, CardType choice) {
        GameSession session = sessionFor(gameId, playerId);
        synchronized (session) {
            engine.chooseAction(session, playerId, choice);
        }
    }

    @Override
    public GameStateView getBoardState(UUID gameId, String playerId) {
        GameSession session = sessionFor(gameId, playerId);
        synchronized (session) {
            return GameSnapshotFactory.board(gameId, session);
        }
    }

    @Override
    public void removePlayer(UUID gameId, String playerId) {
        GameSession session = sessions.find(gameId);
        if (session == null) {
            stopIfTooFewPlayers(gameId);
            return;
        }
        synchronized (session) {
            engine.removePlayer(session, playerId);
        }
    }

    /** Nobody has opened the game yet: remember now that the race cannot go on with the players left. */
    private void stopIfTooFewPlayers(UUID gameId) {
        GameRoom room = roomService.getRoomByGameId(gameId);
        if (room != null && room.status() == RoomStatus.STARTED && !room.training()
                && room.players().size() < GameRoom.MIN_PLAYERS) {
            GameSession session = createSession(room);
            session.stop();
            sessions.save(gameId, session);
        }
    }

    @Override
    public void endGame(UUID gameId) {
        sessions.remove(gameId);
    }

    @Override
    public void markPlayerReady(String gameId, String playerId, boolean isReady) {
        GameSession session = sessions.find(UUID.fromString(gameId));
        if (session == null) {
            throw new IllegalStateException("Game session not found for gameId: " + gameId);
        }
        synchronized (session) {
            session.setPlayerReady(playerId, isReady);
        }
        eventPublisher.publishPlayerReady(gameId, playerId, isReady);
    }

}
