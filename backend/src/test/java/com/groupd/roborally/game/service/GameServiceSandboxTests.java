package com.groupd.roborally.game.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.game.repository.GameSessionRepository;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;

import com.groupd.roborally.game.service.engine.GameEngine;

import com.groupd.roborally.room.service.RoomService;

import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.dto.response.PendingChoiceResultResponse;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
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
        GameSession session = new GameSession(new GameMap(8, 8, List.of(), List.of()));
        session.addPlayer("a", new Position(0, 1), Direction.EAST);
        session.addPlayer("b", new Position(0, 5), Direction.EAST);
        session.getPlayerMat("a").getCurrentHand().addAll(Card.allOf(sandboxFirst.registers()));
        session.getPlayerMat("b").getCurrentHand().addAll(Card.allOf(plain.registers()));
        games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine(), COORDINATOR);
        ((GameSessionRepository) ReflectionTestUtils.getField(games, "sessionRepository")).save(gameId, session);
    }

    @Test
    void verifyTheRoundWaitsForTheSandboxPlayerThenMovesTheirRobotAsChosen() {
        games.submitPlayerRegisters(gameId, "a", sandboxFirst);
        games.submitPlayerRegisters(gameId, "b", plain);

        GameStateResultResponse waiting = games.getGameState(gameId, "b");
        var pending = waiting.pendingChoices().getFirst();
        assertEquals("a", pending.playerId());
        assertEquals(1, pending.registerNumber());
        assertEquals(CardType.SANDBOX_ROUTINE, pending.card());
        assertEquals(ACTIONS, pending.options());
        assertNull(pending.deadline());
        games.startChoiceTimer(gameId, "a", pending.presentationId());
        assertNotNull(games.getGameState(gameId, "b").pendingChoices().getFirst().deadline());
        // b comes after a in priority, so b hasn't moved yet either.
        assertEquals(0, waiting.robots().get(1).x());
        assertThrows(IllegalArgumentException.class, () -> games.chooseAction(gameId, "a", CardType.AGAIN));

        games.chooseAction(gameId, "a", CardType.MOVE_3);

        GameStateResultResponse done = games.getGameState(gameId, "a");
        assertEquals(2, done.round());
        assertTrue(done.pendingChoices().isEmpty());
        assertEquals(3, done.robots().getFirst().x());
        assertEquals(1, done.robots().get(1).x());
        assertEquals(CardType.SANDBOX_ROUTINE, done.lastResolution().steps().getFirst().phases().getFirst().robots().getFirst().card());
    }
}
