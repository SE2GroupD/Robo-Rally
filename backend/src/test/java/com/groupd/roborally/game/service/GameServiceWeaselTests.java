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
        session = new GameSession(new GameMap(8, 8, List.of(), List.of()));
        session.addPlayer("a", new Position(0, 1), Direction.EAST);
        session.addPlayer("b", new Position(0, 5), Direction.EAST);
        session.getPlayerMat("a").getCurrentHand().addAll(Card.allOf(weaselSecond.registers()));
        session.getPlayerMat("b").getCurrentHand().addAll(Card.allOf(plain.registers()));
        games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine(), COORDINATOR);
        ((GameSessionRepository) ReflectionTestUtils.getField(games, "sessionRepository")).save(gameId, session);
    }

    @Test
    void verifyTheRoundWaitsForTheChoiceWhileEveryoneSeesTheRegistersSoFar() {
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        GameStateResultResponse state = games.getGameState(gameId, "b");
        assertEquals(1, state.round());
        var pending = state.pendingChoices().getFirst();
        assertEquals("a", pending.playerId());
        assertEquals(2, pending.registerNumber());
        assertEquals(CardType.WEASEL_ROUTINE, pending.card());
        assertEquals(TURNS, pending.options());
        assertNull(pending.deadline());
        games.startChoiceTimer(gameId, "a", pending.presentationId());
        assertNotNull(games.getGameState(gameId, "b").pendingChoices().getFirst().deadline());
        assertEquals(1, state.lastResolution().round());
        assertEquals(1, state.lastResolution().steps().size());
        var revealed = state.lastResolution().revealedRegisters();
        assertEquals(2, revealed.size());
        assertEquals(java.util.Map.of("a", CardType.WEASEL_ROUTINE, "b", CardType.MOVE_1), revealed.get(1));
        assertEquals(revealed, games.getGameState(gameId, "a").lastResolution().revealedRegisters());
        assertEquals(0, state.lastResolution().startingRobots().getFirst().x());
        assertEquals(1, state.robots().getFirst().x());
        // Still locked in: nobody can program until the round is over.
        assertEquals(List.of("a", "b"), state.lockedInPlayerIds());

        games.chooseAction(gameId, "a", CardType.TURN_RIGHT);

        GameStateResultResponse done = games.getGameState(gameId, "a");
        assertEquals(2, done.round());
        assertTrue(done.pendingChoices().isEmpty());
        assertEquals(1, done.lastResolution().round());
        assertEquals(5, done.lastResolution().steps().size());
        assertEquals(5, done.lastResolution().revealedRegisters().size());
        assertEquals(revealed, done.lastResolution().revealedRegisters().subList(0, 2));
        assertEquals(CardType.WEASEL_ROUTINE, done.lastResolution().steps().get(1).phases().getFirst().robots().getFirst().card());
        assertEquals(Direction.SOUTH, done.robots().getFirst().direction());
        assertEquals(2, done.robots().getFirst().y());
        assertTrue(done.lockedInPlayerIds().isEmpty());
    }

    @Test
    void verifyOnlyThePlayerTheRoundIsWaitingOnCanChoose() {
        var noRound = assertThrows(IllegalStateException.class, () -> games.chooseAction(gameId, "a", CardType.TURN_LEFT));
        assertEquals("There is no choice to make right now.", noRound.getMessage());

        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        assertThrows(IllegalStateException.class, () -> games.chooseAction(gameId, "b", CardType.TURN_LEFT));
        games.startChoiceTimer(gameId, "a", games.getGameState(gameId, "a").pendingChoices().getFirst().presentationId());
        assertThrows(IllegalArgumentException.class, () -> games.chooseAction(gameId, "a", CardType.MOVE_2));
        assertEquals(1, games.getGameState(gameId, "a").round());
    }

    /** A third robot, so the race can go on when one of the others leaves. */
    private void withThirdPlayerLockedIn() {
        session.addPlayer("c", new Position(0, 3), Direction.EAST);
        session.getPlayerMat("c").getCurrentHand().addAll(Card.allOf(plain.registers()));
        session.getPlayerMat("c").discardRemainingHand(Card.allOf(plain.registers()));
        session.submitRegisters("c", Card.allOf(plain.registers()));
    }

    @Test
    void verifyTheRoundCarriesOnWhenTheChoosingPlayerLeaves() {
        withThirdPlayerLockedIn();
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        games.removePlayer(gameId, "a");

        GameStateResultResponse state = games.getGameState(gameId, "b");
        assertEquals(2, state.round());
        assertEquals(2, state.robots().size());
        assertEquals(2, state.robots().getFirst().x());
    }

    @Test
    void verifyTheRoundKeepsWaitingWhenSomeoneElseLeaves() {
        withThirdPlayerLockedIn();
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        games.removePlayer(gameId, "b");

        GameStateResultResponse state = games.getGameState(gameId, "a");
        assertEquals(1, state.round());
        assertEquals("a", state.pendingChoices().getFirst().playerId());
    }

    @Test
    void verifyTheRaceStopsWhenOnlyOnePlayerIsLeftMidRound() {
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);

        games.removePlayer(gameId, "b");

        GameStateResultResponse state = games.getGameState(gameId, "a");
        assertTrue(state.stopped());
        assertTrue(state.pendingChoices().isEmpty());
        assertThrows(IllegalStateException.class, () -> games.chooseAction(gameId, "a", CardType.TURN_LEFT));
    }
    @Test
    void recoveryPreservesPendingChoiceAndOnlyReturnsTheCallersLockedProgram() {
        games.submitPlayerRegisters(gameId, "a", weaselSecond);
        games.submitPlayerRegisters(gameId, "b", plain);
        var first = games.getRecoverySnapshot(gameId, "a");
        var second = games.getRecoverySnapshot(gameId, "b");
        assertEquals(first.state(), second.state());
        assertEquals("a", first.state().pendingChoices().getFirst().playerId());
        assertEquals(weaselSecond.registers(), first.hand().lockedRegisters());
        assertEquals(plain.registers(), second.hand().lockedRegisters());
        assertEquals("a", first.hand().playerId());
        assertEquals("b", second.hand().playerId());
        games.startChoiceTimer(gameId, "a", first.state().pendingChoices().getFirst().presentationId());
        games.chooseAction(gameId, "a", CardType.TURN_RIGHT, first.state().round());
        var done = games.getGameState(gameId, "a");
        assertTrue(done.revision() > first.state().revision());
        assertTrue(done.pendingChoices().isEmpty());
        assertEquals(2, done.round());
        assertEquals("a", first.state().pendingChoices().getFirst().playerId());
    }

}
