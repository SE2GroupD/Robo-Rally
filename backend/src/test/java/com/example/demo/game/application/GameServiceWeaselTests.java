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

/** The round stops at a Weasel Routine until its player picks a turn. */
class GameServiceWeaselTests {

    private static final List<CardType> TURNS = List.of(CardType.TURN_LEFT, CardType.TURN_RIGHT, CardType.U_TURN);

    private final UUID gameId = UUID.randomUUID();
    private final ProgramSubmission weaselSecond = new ProgramSubmission(List.of(
            CardType.MOVE_1, CardType.WEASEL_ROUTINE, CardType.MOVE_1, CardType.POWER_UP, CardType.POWER_UP));
    private final ProgramSubmission plain = new ProgramSubmission(List.of(
            CardType.MOVE_1, CardType.MOVE_1, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP));
    private GameApplicationService games;
    private GameSession session;

    @BeforeEach
    void setUp() {
        RoomService rooms = mock(RoomService.class);
        GameRoom room = new GameRoom(gameId, "ABC234", "a",
                List.of(new RoomPlayer("a", "A", 1), new RoomPlayer("b", "B", 2)), RoomStatus.STARTED);
        when(rooms.getRoom(gameId, "a")).thenReturn(room);
        when(rooms.getRoom(gameId, "b")).thenReturn(room);
        session = new GameSession(new GameBoard(8, 8, List.of(), List.of()));
        session.addPlayer("a", new Position(0, 1), Direction.EAST);
        session.addPlayer("b", new Position(0, 5), Direction.EAST);
        session.getDeck("a").getCurrentHand().addAll(weaselSecond.registers());
        session.getDeck("b").getCurrentHand().addAll(plain.registers());
        games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine());
        ((GameSessionRepository) ReflectionTestUtils.getField(games, "sessions")).save(gameId, session);
    }

    @Test
    void theRoundWaitsForTheChoiceWhileEveryoneSeesTheRegistersSoFar() {
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        GameStateView state = games.getBoardState(gameId, "b");
        assertEquals(1, state.round());
        assertEquals(List.of(new PendingChoiceView("a", 2, CardType.WEASEL_ROUTINE, TURNS)), state.pendingChoices());
        assertEquals(1, state.lastResolution().round());
        assertEquals(1, state.lastResolution().steps().size());
        assertEquals(0, state.lastResolution().startingRobots().getFirst().x());
        assertEquals(1, state.robots().getFirst().x());
        // Still locked in: nobody can program until the round is over.
        assertEquals(List.of("a", "b"), state.lockedInPlayerIds());

        games.chooseAction(gameId, "a", CardType.TURN_RIGHT);

        GameStateView done = games.getBoardState(gameId, "a");
        assertEquals(2, done.round());
        assertTrue(done.pendingChoices().isEmpty());
        assertEquals(1, done.lastResolution().round());
        assertEquals(5, done.lastResolution().steps().size());
        assertEquals(CardType.WEASEL_ROUTINE, done.lastResolution().steps().get(1).phases().getFirst().robots().getFirst().card());
        assertEquals(Direction.SOUTH, done.robots().getFirst().direction());
        assertEquals(2, done.robots().getFirst().y());
        assertTrue(done.lockedInPlayerIds().isEmpty());
    }

    @Test
    void onlyThePlayerTheRoundIsWaitingOnCanChoose() {
        var noRound = assertThrows(IllegalStateException.class, () -> games.chooseAction(gameId, "a", CardType.TURN_LEFT));
        assertEquals("There is no choice to make right now.", noRound.getMessage());

        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        assertThrows(IllegalStateException.class, () -> games.chooseAction(gameId, "b", CardType.TURN_LEFT));
        assertThrows(IllegalArgumentException.class, () -> games.chooseAction(gameId, "a", CardType.MOVE_2));
        assertEquals(1, games.getBoardState(gameId, "a").round());
    }

    /** A third robot, so the race can go on when one of the others leaves. */
    private void withThirdPlayerLockedIn() {
        session.addPlayer("c", new Position(0, 3), Direction.EAST);
        session.getDeck("c").getCurrentHand().addAll(plain.registers());
        session.getDeck("c").discardRemainingHand(plain.registers());
        session.submitRegisters("c", plain.registers());
    }

    @Test
    void theRoundCarriesOnWhenTheChoosingPlayerLeaves() {
        withThirdPlayerLockedIn();
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        games.removePlayer(gameId, "a");

        GameStateView state = games.getBoardState(gameId, "b");
        assertEquals(2, state.round());
        assertEquals(2, state.robots().size());
        assertEquals(2, state.robots().getFirst().x());
    }

    @Test
    void theRoundKeepsWaitingWhenSomeoneElseLeaves() {
        withThirdPlayerLockedIn();
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        games.removePlayer(gameId, "b");

        GameStateView state = games.getBoardState(gameId, "a");
        assertEquals(1, state.round());
        assertEquals("a", state.pendingChoices().getFirst().playerId());
    }

    @Test
    void theRaceStopsWhenOnlyOnePlayerIsLeftMidRound() {
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        games.removePlayer(gameId, "b");

        GameStateView state = games.getBoardState(gameId, "a");
        assertTrue(state.stopped());
        assertTrue(state.pendingChoices().isEmpty());
        assertThrows(IllegalStateException.class, () -> games.chooseAction(gameId, "a", CardType.TURN_LEFT));
    }
}
