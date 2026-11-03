package com.example.demo.game.application;

import com.example.demo.game.infrastructure.InMemoryGameSessionRepository;

import com.example.demo.game.domain.GameEngine;

import com.example.demo.room.application.RoomService;

import com.example.demo.game.application.GameStateView;
import com.example.demo.game.application.PendingChoiceView;
import com.example.demo.game.application.ProgramSubmission;
import com.example.demo.game.domain.GameBoard;
import com.example.demo.game.domain.GameSession;
import com.example.demo.game.domain.CardType;
import com.example.demo.game.domain.Direction;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.game.domain.Position;
import com.example.demo.room.domain.RoomPlayer;
import com.example.demo.room.domain.RoomStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The round stops at a Sandbox Routine until its player picks one of its seven actions. */
class GameServiceSandboxTests {

    private static final List<CardType> ACTIONS = List.of(CardType.MOVE_1, CardType.MOVE_2, CardType.MOVE_3,
            CardType.BACK_UP, CardType.TURN_LEFT, CardType.TURN_RIGHT, CardType.U_TURN);

    private final UUID gameId = UUID.randomUUID();
    private final ProgramSubmission sandboxFirst = new ProgramSubmission(List.of(
            CardType.SANDBOX_ROUTINE, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP));
    private final ProgramSubmission plain = new ProgramSubmission(List.of(
            CardType.MOVE_1, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP));
    private GameApplicationService games;

    @BeforeEach
    void setUp() {
        RoomService rooms = mock(RoomService.class);
        GameRoom room = new GameRoom(gameId, "ABC234", "a",
                List.of(new RoomPlayer("a", "A", 1), new RoomPlayer("b", "B", 2)), RoomStatus.STARTED);
        when(rooms.getRoom(gameId, "a")).thenReturn(room);
        when(rooms.getRoom(gameId, "b")).thenReturn(room);
        GameSession session = new GameSession(new GameBoard(8, 8, List.of(), List.of()));
        session.addPlayer("a", new Position(0, 1), Direction.EAST);
        session.addPlayer("b", new Position(0, 5), Direction.EAST);
        session.getDeck("a").getCurrentHand().addAll(sandboxFirst.registers());
        session.getDeck("b").getCurrentHand().addAll(plain.registers());
        games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine());
        ((GameSessionRepository) ReflectionTestUtils.getField(games, "sessions")).save(gameId, session);
    }

    @Test
    void theRoundWaitsForTheSandboxPlayerThenMovesTheirRobotAsChosen() {
        games.submitPlayerRegisters(gameId, "a", sandboxFirst);
        games.submitPlayerRegisters(gameId, "b", plain);

        GameStateView waiting = games.getBoardState(gameId, "b");
        assertEquals(List.of(new PendingChoiceView("a", 1, CardType.SANDBOX_ROUTINE, ACTIONS)), waiting.pendingChoices());
        // b comes after a in priority, so b hasn't moved yet either.
        assertEquals(0, waiting.robots().get(1).x());
        assertThrows(IllegalArgumentException.class, () -> games.chooseAction(gameId, "a", CardType.AGAIN));

        games.chooseAction(gameId, "a", CardType.MOVE_3);

        GameStateView done = games.getBoardState(gameId, "a");
        assertEquals(2, done.round());
        assertTrue(done.pendingChoices().isEmpty());
        assertEquals(3, done.robots().getFirst().x());
        assertEquals(1, done.robots().get(1).x());
        assertEquals(CardType.SANDBOX_ROUTINE, done.lastResolution().steps().getFirst().phases().getFirst().robots().getFirst().card());
    }
}
