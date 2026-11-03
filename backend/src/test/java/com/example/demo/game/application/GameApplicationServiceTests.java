package com.example.demo.game.application;

import com.example.demo.game.infrastructure.InMemoryGameSessionRepository;

import com.example.demo.game.domain.GameSession;

import com.example.demo.game.domain.GameEngine;

import com.example.demo.room.application.RoomService;

import com.example.demo.game.application.GameStateView;
import com.example.demo.game.application.PlayerHandView;
import com.example.demo.game.application.ProgramSubmission;
import com.example.demo.game.domain.GameBoard;
import com.example.demo.game.domain.CardType;
import com.example.demo.game.domain.Direction;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.game.domain.Position;
import com.example.demo.room.domain.RoomPlayer;
import com.example.demo.room.domain.RoomStatus;
import com.example.demo.game.domain.Tile;
import com.example.demo.game.domain.Walls;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class GameApplicationServiceTests {

    private final UUID gameId = UUID.randomUUID();
    private final RoomService rooms = mock(RoomService.class);
    private final GameEventPublisher publisher = mock(GameEventPublisher.class);
    private final GameApplicationService games = new GameApplicationService(rooms, publisher, new InMemoryGameSessionRepository(), new GameEngine());

    @Test
    void readyPublishesOnlyAfterSuccessfulUpdateOutsideSessionLock() {
        var session = new GameSession(new GameBoard(5, 5, List.of(), List.of()));
        session.addPlayer("player", new Position(0, 0), Direction.EAST);
        @SuppressWarnings("unchecked")
        var sessions = (GameSessionRepository)
                org.springframework.test.util.ReflectionTestUtils.getField(games, "sessions");
        sessions.save(gameId, session);
        org.mockito.Mockito.doAnswer(invocation -> {
            assertFalse(Thread.holdsLock(session));
            return null;
        }).when(publisher).publishPlayerReady(org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyBoolean());

        games.markPlayerReady(gameId.toString(), "player", true);
        games.markPlayerReady(gameId.toString(), "player", false);
        org.mockito.Mockito.verify(publisher).publishPlayerReady(gameId.toString(), "player", true);
        org.mockito.Mockito.verify(publisher).publishPlayerReady(gameId.toString(), "player", false);
        assertThrows(IllegalStateException.class,
                () -> games.markPlayerReady(gameId.toString(), "outsider", true));
        assertThrows(IllegalStateException.class,
                () -> games.markPlayerReady(UUID.randomUUID().toString(), "player", true));
        org.mockito.Mockito.verifyNoMoreInteractions(publisher);
    }

    private final GameBoard board = walledOffCheckpoints();

    /**
     * Three spawns on the left edge. The checkpoints sit in a bottom row that a wall
     * seals off, so random hands can never produce a winner and end the match early.
     * Checkpoint 2 appears twice to check that totals count distinct numbers.
     */
    private static GameBoard walledOffCheckpoints() {
        List<Tile> tiles = new ArrayList<>(List.of(
                Tile.spawnPoint(0, 0), Tile.spawnPoint(0, 1), Tile.spawnPoint(0, 2),
                Tile.checkpoint(7, 4, 1), Tile.checkpoint(6, 4, 2), Tile.checkpoint(5, 4, 2)));
        for (int x = 0; x < 8; x++) {
            tiles.add(Tile.withWalls(x, 3, new Walls(false, false, true, false)));
        }
        return new GameBoard(8, 5, tiles);
    }

    @BeforeEach
    void setUp() {
        when(rooms.boardFor(org.mockito.ArgumentMatchers.any())).thenReturn(board);
    }

    private GameRoom room(RoomStatus status, RoomPlayer... players) {
        GameRoom room = new GameRoom(gameId, "ABCDEF", players[0].playerId(), List.of(players), status);
        for (RoomPlayer player : players) {
            when(rooms.getRoom(gameId, player.playerId())).thenReturn(room);
        }
        return room;
    }

    private void startedWith(String... playerIds) {
        room(RoomStatus.STARTED, Arrays.stream(playerIds)
                .map(id -> new RoomPlayer(id, id, 1))
                .toArray(RoomPlayer[]::new));
    }

    private ProgramSubmission programFromHand(String playerId) {
        // Leave Weasel and Sandbox Routine out so the round resolves without stopping for a choice.
        return new ProgramSubmission(games.getPlayerHand(gameId, playerId).cards().stream()
                .filter(card -> card != CardType.WEASEL_ROUTINE && card != CardType.SANDBOX_ROUTINE)
                .limit(5)
                .toList());
    }

    @Test
    void gameMustHaveStarted() {
        room(RoomStatus.WAITING, new RoomPlayer("a", "A", 1));

        var error = assertThrows(IllegalStateException.class, () -> games.getBoardState(gameId, "a"));
        assertEquals("The game has not started yet.", error.getMessage());
    }

    @Test
    void playersStartOnTheirChosenTileOrTheNextSpawnFacingEast() {
        room(RoomStatus.STARTED,
                new RoomPlayer("a", "A", 1),
                new RoomPlayer("b", "B", 2, new Position(0, 2)));

        GameStateView state = games.getBoardState(gameId, "a");

        assertEquals(gameId, state.gameId());
        assertEquals(8, state.width());
        assertEquals(5, state.height());
        assertEquals(1, state.round());
        assertEquals(2, state.totalCheckpoints());
        assertNull(state.winner());
        assertNull(state.lastResolution());
        assertEquals(List.of(), state.lockedInPlayerIds());
        assertEquals(List.of(0, 0), state.robots().stream().map(r -> r.x()).toList());
        assertEquals(List.of(0, 2), state.robots().stream().map(r -> r.y()).toList());
        assertTrue(state.robots().stream().allMatch(r -> r.direction() == Direction.EAST));
        assertEquals(1, state.checkpointProgress().getFirst().nextCheckpoint());
    }

    @Test
    void moreRobotsThanSpawnsCannotStart() {
        startedWith("a", "b", "c", "d");

        var error = assertThrows(IllegalStateException.class, () -> games.getBoardState(gameId, "a"));
        assertTrue(error.getMessage().contains("max 3"), error.getMessage());
    }

    @Test
    void handIsDealtOnceAndRepeatedUntilLockedIn() {
        startedWith("a");

        PlayerHandView first = games.getPlayerHand(gameId, "a");
        PlayerHandView again = games.getPlayerHand(gameId, "a");

        assertEquals(9, first.cards().size());
        assertEquals(13, first.drawPileCount());
        assertEquals(0, first.discardPileCount());
        assertFalse(first.isLockedIn());
        assertEquals(first, again);
    }

    @Test
    void lockedInPlayersSeeTheirRegistersInsteadOfAHand() {
        startedWith("a", "b");
        ProgramSubmission program = programFromHand("a");

        games.submitPlayerRegisters(gameId, "a", program);
        PlayerHandView hand = games.getPlayerHand(gameId, "a");

        assertTrue(hand.isLockedIn());
        assertEquals(List.of(), hand.cards());
        assertEquals(program.registers(), hand.lockedRegisters());
        assertEquals(4, hand.discardPileCount());
        assertEquals(List.of("a"), games.getBoardState(gameId, "a").lockedInPlayerIds());
        assertEquals(1, games.getBoardState(gameId, "a").round());

        var error = assertThrows(IllegalStateException.class,
                () -> games.submitPlayerRegisters(gameId, "a", program));
        assertEquals("Registers are already locked in for this round.", error.getMessage());
    }

    @Test
    void roundResolvesWhenTheLastPlayerLocksIn() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));

        GameStateView state = games.getBoardState(gameId, "a");
        assertEquals(2, state.round());
        assertEquals(List.of(), state.lockedInPlayerIds());
        assertNotNull(state.lastResolution());
        assertEquals(1, state.lastResolution().round());
        assertEquals(List.of(1, 2, 3, 4, 5),
                state.lastResolution().steps().stream().map(step -> step.registerNumber()).toList());
        assertEquals(2, state.lastResolution().startingRobots().size());

        // Played and unplayed cards are all in the discard pile for the next deal.
        PlayerHandView next = games.getPlayerHand(gameId, "a");
        assertFalse(next.isLockedIn());
        assertEquals(9, next.cards().size());
        assertEquals(9, next.discardPileCount());
        assertEquals(4, next.drawPileCount());
    }

    @Test
    void submissionsMustBeFiveRealCardsFromADealtHand() {
        startedWith("a");
        List<CardType> withNull = new ArrayList<>(List.of(
                CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));
        withNull.add(null);

        assertThrows(IllegalArgumentException.class,
                () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(List.of(CardType.MOVE_1))));
        assertThrows(IllegalArgumentException.class,
                () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(withNull)));

        var noHand = assertThrows(IllegalStateException.class, () -> games.submitPlayerRegisters(gameId, "a",
                new ProgramSubmission(List.of(CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1))));
        assertEquals("No hand has been dealt yet.", noHand.getMessage());
    }

    @Test
    void cardsThatWereNotDealtAreRejected() {
        startedWith("a");
        List<CardType> hand = games.getPlayerHand(gameId, "a").cards();
        CardType notDealt = Arrays.stream(CardType.values()).filter(card -> !hand.contains(card)).findFirst().orElseThrow();
        List<CardType> program = new ArrayList<>(hand.subList(0, 4));
        program.add(notDealt);

        assertThrows(IllegalArgumentException.class,
                () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(program)));
        assertFalse(games.getPlayerHand(gameId, "a").isLockedIn());
    }

    @Test
    void leavingPlayerWhoWasBeingWaitedOnTriggersResolution() {
        startedWith("a", "b", "c");
        games.getPlayerHand(gameId, "b"); // session exists with every player
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        games.submitPlayerRegisters(gameId, "c", programFromHand("c"));

        games.removePlayer(gameId, "b");

        GameStateView state = games.getBoardState(gameId, "a");
        assertEquals(2, state.round());
        assertFalse(state.stopped());
        assertEquals(List.of("a", "c"), state.robots().stream().map(r -> r.playerId()).toList());
    }

    @Test
    void theRaceStopsWhenFewerThanTwoPlayersAreLeft() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        games.removePlayer(gameId, "b");

        GameStateView state = games.getBoardState(gameId, "a");
        assertTrue(state.stopped());
        assertNull(state.winner());
        assertEquals(1, state.round());
        assertThrows(IllegalStateException.class, () -> games.getPlayerHand(gameId, "a"));
        assertThrows(IllegalStateException.class, () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(
                List.of(CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1))));
        // A stopped race stays stopped.
        games.removePlayer(gameId, "a");
        assertTrue(games.getBoardState(gameId, "a").stopped());
    }

    @Test
    void aRaceNobodyOpenedYetIsStoppedWhenTooFewPlayersAreLeft() {
        RoomPlayer a = new RoomPlayer("a", "a", 1);
        GameRoom alone = new GameRoom(gameId, "ABCDEF", "a", List.of(a), RoomStatus.STARTED);
        when(rooms.getRoom(gameId, "a")).thenReturn(alone);
        when(rooms.getRoomByGameId(gameId)).thenReturn(alone);

        games.removePlayer(gameId, "b");

        assertTrue(games.getBoardState(gameId, "a").stopped());
    }

    @Test
    void removingWithoutASessionLeavesRoomsThatCanStillRaceAlone() {
        RoomPlayer a = new RoomPlayer("a", "a", 1);
        RoomPlayer b = new RoomPlayer("b", "b", 2);
        for (GameRoom room : List.of(
                new GameRoom(gameId, "ABCDEF", "a", List.of(a), RoomStatus.WAITING),
                new GameRoom(gameId, "ABCDEF", "a", List.of(a), RoomStatus.STARTED, true),
                new GameRoom(gameId, "ABCDEF", "a", List.of(a, b), RoomStatus.STARTED))) {
            when(rooms.getRoomByGameId(gameId)).thenReturn(room);
            games.removePlayer(gameId, "c");
        }
        startedWith("a");

        assertFalse(games.getBoardState(gameId, "a").stopped());
    }

    @Test
    void leavingWhileOthersAreStillProgrammingDoesNotResolve() {
        startedWith("a", "b", "c");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        games.removePlayer(gameId, "b");

        assertEquals(1, games.getBoardState(gameId, "a").round());
    }

    @Test
    void removingFromAGameWithoutASessionIsANoOp() {
        games.removePlayer(UUID.randomUUID(), "anyone");
    }

    @Test
    void endingTheGameDiscardsItsSession() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));
        assertEquals(2, games.getBoardState(gameId, "a").round());

        games.endGame(gameId);

        assertEquals(1, games.getBoardState(gameId, "a").round());
    }

    @Test
    void readinessNeedsALiveSessionAndAKnownPlayer() {
        startedWith("a");

        var noSession = assertThrows(IllegalStateException.class, () -> games.markPlayerReady(gameId.toString(), "a", true));
        assertTrue(noSession.getMessage().contains(gameId.toString()));

        games.getBoardState(gameId, "a");
        games.markPlayerReady(gameId.toString(), "a", true);
        assertThrows(IllegalStateException.class, () -> games.markPlayerReady(gameId.toString(), "ghost", true));
        assertThrows(IllegalArgumentException.class, () -> games.markPlayerReady("not-a-uuid", "a", true));
    }

    @Test
    void sessionsAreKeptPerGame() {
        startedWith("a");
        UUID otherGame = UUID.randomUUID();
        GameRoom other = new GameRoom(otherGame, "GHJKLM", "a", List.of(new RoomPlayer("a", "A", 1)), RoomStatus.STARTED);
        when(rooms.getRoom(otherGame, "a")).thenReturn(other);

        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        assertEquals(2, games.getBoardState(gameId, "a").round());
        assertEquals(1, games.getBoardState(otherGame, "a").round());
        assertNotEquals(games.getBoardState(gameId, "a").gameId(), games.getBoardState(otherGame, "a").gameId());
    }
}
