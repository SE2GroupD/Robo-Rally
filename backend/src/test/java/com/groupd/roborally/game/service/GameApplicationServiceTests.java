package com.groupd.roborally.game.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.game.repository.GameSessionRepository;
import com.groupd.roborally.support.SafeHands;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;

import com.groupd.roborally.game.model.GameSession;

import com.groupd.roborally.game.service.engine.GameEngine;

import com.groupd.roborally.room.service.RoomService;

import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.model.Walls;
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
    private final GameSessionRepository sessionRepository = new InMemoryGameSessionRepository();
    private final GameApplicationService games = new GameApplicationService(rooms, publisher, sessionRepository,
            new GameEngine(), COORDINATOR);

    @Test
    void failedHistoryWriteDoesNotMarkMatchRecordedAndNextStateChangeRetries() {
        GameRoom room = createRoom(RoomStatus.STARTED,
                new RoomPlayer("a", "A", 1), new RoomPlayer("b", "B", 2));
        when(rooms.getRoomByGameId(gameId)).thenReturn(room);
        MatchHistoryService history = mock(MatchHistoryService.class);
        org.mockito.Mockito.doThrow(new IllegalStateException("database unavailable"))
                .doNothing().when(history).recordMatch(org.mockito.ArgumentMatchers.eq(room),
                        org.mockito.ArgumentMatchers.any(GameSession.class));
        InMemoryGameSessionRepository sessions = new InMemoryGameSessionRepository();
        GameApplicationService service = new GameApplicationService(
                rooms, publisher, sessions, new GameEngine(), COORDINATOR, history, null);

        service.getGameState(gameId, "a");
        service.removePlayer(gameId, "b");
        assertFalse(sessions.find(gameId).isHistoryRecorded());

        service.markPlayerReady(gameId.toString(), "a", true);
        assertTrue(sessions.find(gameId).isHistoryRecorded());
        org.mockito.Mockito.verify(history, org.mockito.Mockito.times(2))
                .recordMatch(org.mockito.ArgumentMatchers.eq(room),
                        org.mockito.ArgumentMatchers.same(sessions.find(gameId)));
    }

    @Test
    void readyPublishesOnlyAfterSuccessfulUpdateOutsideSessionLock() {
        startedWith("player");
        when(rooms.getRoom(gameId, "outsider")).thenThrow(new IllegalStateException("not a member"));
        UUID missingId = UUID.randomUUID();
        when(rooms.getRoom(missingId, "player")).thenThrow(new IllegalStateException("room missing"));
        var session = new GameSession(new GameMap(5, 5, List.of(), List.of()));
        session.addPlayer("player", new Position(0, 0), Direction.EAST);
        @SuppressWarnings("unchecked")
        var sessions = (GameSessionRepository) org.springframework.test.util.ReflectionTestUtils.getField(games,
                "sessionRepository");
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
                () -> games.markPlayerReady(missingId.toString(), "player", true));
        org.mockito.Mockito.verify(publisher, org.mockito.Mockito.times(2))
                .publishGameState(org.mockito.ArgumentMatchers.any());
        org.mockito.Mockito.verifyNoMoreInteractions(publisher);
    }

    @Test
    void reportedRegistersShowUpInTheStateOfEveryPlayerAndArePublished() {
        startedWith("a", "b");
        games.getGameState(gameId, "a");

        games.updateRegisterProgress(gameId, "a", 3, 1);
        games.updateRegisterProgress(gameId, "b", 1, 1);

        assertEquals(java.util.Map.of("a", 3, "b", 1), games.getGameState(gameId, "b").registerCounts());
        org.mockito.Mockito.verify(publisher, org.mockito.Mockito.times(2))
                .publishGameState(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void reportingTheSameCountAgainChangesNothingAndPublishesNothing() {
        startedWith("a", "b");
        games.updateRegisterProgress(gameId, "a", 2, null);
        long revision = games.getGameState(gameId, "a").revision();

        games.updateRegisterProgress(gameId, "a", 2, null);
        games.updateRegisterProgress(gameId, "b", 0, null);

        assertEquals(revision, games.getGameState(gameId, "a").revision());
        org.mockito.Mockito.verify(publisher, org.mockito.Mockito.times(1))
                .publishGameState(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void removingACardLowersTheCountForEveryone() {
        startedWith("a", "b");

        games.updateRegisterProgress(gameId, "a", 4, null);
        games.updateRegisterProgress(gameId, "a", 3, null);

        assertEquals(3, games.getGameState(gameId, "b").registerCounts().get("a"));
    }

    @Test
    void aSubmittedPlayerShowsFiveOfFiveAndSubmittedAndCannotChangeIt() {
        startedWith("a", "b");
        games.updateRegisterProgress(gameId, "a", 2, null);
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        games.updateRegisterProgress(gameId, "a", 1, null);

        GameStateResultResponse state = games.getGameState(gameId, "b");
        assertEquals(5, state.registerCounts().get("a"));
        assertEquals(0, state.registerCounts().get("b"));
        assertEquals(List.of("a"), state.lockedInPlayerIds());
    }

    @Test
    void everyPlayersCountStartsAtZeroInTheNextRound() {
        startedWith("a", "b");
        games.updateRegisterProgress(gameId, "a", 4, null);
        games.updateRegisterProgress(gameId, "b", 2, null);
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));

        GameStateResultResponse state = games.getGameState(gameId, "a");

        assertEquals(2, state.round());
        assertEquals(java.util.Map.of("a", 0, "b", 0), state.registerCounts());
        assertTrue(state.lockedInPlayerIds().isEmpty());
    }

    @Test
    void disconnectedPlayerWaitsForTheSharedProgrammingTimer() {
        startedWith("a", "b");
        games.getPlayerHand(gameId, "a");
        SafeHands.replaceHand(sessionRepository.find(gameId).getPlayerMat("a"));
        var draft = java.util.Arrays.asList(null, CardType.TURN_LEFT, null, null, null);
        games.updateProgramDraft(gameId, "a", draft, 1);
        games.handleDisconnectedPlayerTimeout(gameId, "a");
        assertTrue(games.getGameState(gameId, "b").lockedInPlayerIds().isEmpty());
        assertNull(games.getGameState(gameId, "b").programmingDeadline());
        assertEquals(draft, games.getRecoverySnapshot(gameId, "a").hand().draftRegisters());

        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));
        var session = sessionRepository.find(gameId);
        var deadline = session.getProgrammingDeadline();
        games.handleDisconnectedPlayerTimeout(gameId, "a");
        assertEquals(deadline, session.getProgrammingDeadline());
        assertFalse(session.getPlayerMat("a").isLockedIn());

        var expired = java.time.Instant.now().minusSeconds(1);
        session.setProgrammingDeadline(expired);
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "expireProgramming", gameId, session, 1, expired);
        assertEquals(CardType.TURN_LEFT, games.getRecoverySnapshot(gameId, "a").hand().autoProgram().get(1));
        assertEquals(List.of(0, 2, 3, 4), games.getRecoverySnapshot(gameId, "a").hand().autoRegisterIndexes());
    }

    @Test
    void registerProgressIsRefusedForABadCountAStaleRoundAnOutsiderAndAFinishedGame() {
        startedWith("a", "b");
        when(rooms.getRoom(gameId, "outsider")).thenThrow(new IllegalStateException("not a member"));

        assertThrows(IllegalArgumentException.class, () -> games.updateRegisterProgress(gameId, "a", 6, null));
        assertThrows(IllegalArgumentException.class, () -> games.updateRegisterProgress(gameId, "a", -1, null));
        assertThrows(IllegalStateException.class, () -> games.updateRegisterProgress(gameId, "a", 2, 5));
        assertThrows(IllegalStateException.class, () -> games.updateRegisterProgress(gameId, "outsider", 2, null));
        sessionRepository.find(gameId).stop();
        assertThrows(IllegalStateException.class, () -> games.updateRegisterProgress(gameId, "a", 2, null));
        assertEquals(0, games.getGameState(gameId, "a").registerCounts().get("a"));
    }

    private final GameMap board = walledOffCheckpoints();

    /**
     * Three spawns on the left edge. The checkpoints sit in a bottom row that a
     * wall
     * seals off, so random hands can never produce a winner and end the match
     * early.
     * Checkpoint 2 appears twice to check that totals count distinct numbers.
     */
    private static GameMap walledOffCheckpoints() {
        List<Tile> tiles = new ArrayList<>(List.of(
                Tile.createSpawnPoint(0, 0), Tile.createSpawnPoint(0, 1), Tile.createSpawnPoint(0, 2),
                Tile.createCheckpoint(7, 4, 1), Tile.createCheckpoint(6, 4, 2), Tile.createCheckpoint(5, 4, 2)));
        for (int x = 0; x < 8; x++) {
            tiles.add(Tile.createWithWalls(x, 3, new Walls(false, false, true, false)));
        }
        return new GameMap(8, 5, tiles);
    }

    private void beginInteractiveChoice() {
        beginInteractiveChoice(CardType.WEASEL_ROUTINE);
    }

    private void beginInteractiveChoice(CardType routine) {
        startedWith("a", "b");
        games.getPlayerHand(gameId, "a");
        var mat = sessionRepository.find(gameId).getPlayerMat("a");
        mat.getCurrentHand().clear();
        mat.getCurrentHand().addAll(com.groupd.roborally.game.model.Card.allOf(List.of(
                routine, CardType.TURN_LEFT, CardType.TURN_LEFT,
                CardType.TURN_RIGHT, CardType.TURN_RIGHT)));
        games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(List.of(
                routine, CardType.TURN_LEFT, CardType.TURN_LEFT,
                CardType.TURN_RIGHT, CardType.TURN_RIGHT)));
        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));
    }

    @Test
    void interactiveDeadlineIsSharedAndDoesNotRestartOnRefresh() {
        beginInteractiveChoice();
        var first = games.getGameState(gameId, "a").pendingChoices().getFirst();
        var second = games.getRecoverySnapshot(gameId, "b").state().pendingChoices().getFirst();
        assertNull(first.deadline());
        assertNotNull(first.presentationId());
        assertEquals(first.presentationId(), second.presentationId());
        var choiceId = first.presentationId();
        assertThrows(IllegalStateException.class, () -> games.startChoiceTimer(gameId, "b", choiceId));
        assertThrows(IllegalStateException.class, () -> games.startChoiceTimer(gameId, "a", UUID.randomUUID()));
        games.startChoiceTimer(gameId, "a", first.presentationId());
        first = games.getGameState(gameId, "a").pendingChoices().getFirst();
        second = games.getRecoverySnapshot(gameId, "b").state().pendingChoices().getFirst();
        assertNotNull(first.deadline());
        assertEquals(first.deadline(), second.deadline());
        games.startChoiceTimer(gameId, "a", first.presentationId());
        assertEquals(first.deadline(), games.getGameState(gameId, "a").pendingChoices().getFirst().deadline());
        var deadline = first.deadline();
        games.chooseAction(gameId, "a", CardType.TURN_RIGHT, 1, deadline);
        assertThrows(IllegalStateException.class,
                () -> games.chooseAction(gameId, "a", CardType.TURN_LEFT, 1, deadline));
        assertThrows(IllegalStateException.class, () -> games.startChoiceTimer(gameId, "a", choiceId));
    }

    @Test
    void choiceTimerWaitsForPresentationAndFallbackStartsOnlyOnce() {
        beginInteractiveChoice();
        var session = sessionRepository.find(gameId);
        var id = session.getChoicePresentationId();
        assertNotNull(id);
        assertNull(session.getChoiceDeadline());
        assertThrows(IllegalStateException.class, () -> games.chooseAction(gameId, "a", CardType.TURN_RIGHT));
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "fallbackChoiceTimer", gameId, session, id);
        var deadline = session.getChoiceDeadline();
        assertNotNull(deadline);
        assertTrue(java.time.Duration.between(java.time.Instant.now(), deadline.expiresAt()).toMillis() > 13_000);
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "fallbackChoiceTimer", gameId, session, id);
        assertEquals(deadline, session.getChoiceDeadline());
        games.startChoiceTimer(gameId, "a", id);
        assertEquals(deadline, session.getChoiceDeadline());
    }

    @Test
    void staleChoiceDeadlineDoesNotSubmitAnAction() {
        beginInteractiveChoice();
        var session = sessionRepository.find(gameId);
        games.startChoiceTimer(gameId, "a", session.getChoicePresentationId());
        var deadline = session.getChoiceDeadline();
        assertThrows(IllegalStateException.class, () -> games.chooseAction(
                gameId, "a", CardType.TURN_RIGHT, 1, deadline.expiresAt().minusSeconds(1)));
        assertEquals(deadline, session.getChoiceDeadline());
        assertFalse(games.getGameState(gameId, "a").pendingChoices().isEmpty());
    }

    @Test
    void earlyTimerCallbacksLeaveProgrammingAndChoiceOpen() {
        beginInteractiveChoice();
        var session = sessionRepository.find(gameId);
        var round = session.getActiveRound();
        games.startChoiceTimer(gameId, "a", session.getChoicePresentationId());
        var deadline = session.getChoiceDeadline();
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "expireChoice", gameId, session, round, deadline);
        assertEquals(deadline, session.getChoiceDeadline());
        assertFalse(games.getGameState(gameId, "a").pendingChoices().isEmpty());
    }

    @Test
    void earlyProgrammingTimerCallbackDoesNotCompleteUnsubmittedPrograms() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        var session = sessionRepository.find(gameId);
        var deadline = session.getProgrammingDeadline();
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "expireProgramming", gameId, session, 1, deadline);
        assertEquals(deadline, session.getProgrammingDeadline());
        assertFalse(session.getPlayerMat("b").isLockedIn());
    }

    @Test
    void choiceFallbackWaitsWhileAPauseVoteIsOpen() {
        beginInteractiveChoice();
        var session = sessionRepository.find(gameId);
        var id = session.getChoicePresentationId();
        session.requestPause("a", List.of(), java.time.Instant.now());
        assertTrue(session.isPauseVoteOpen());
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "fallbackChoiceTimer", gameId, session, id);
        assertNull(session.getChoiceDeadline());
        assertEquals(id, session.getChoicePresentationId());
    }

    @Test
    void expiredChoicePicksFirstOptionAndRejectsLateSubmission() {
        beginInteractiveChoice();
        GameSession session = sessionRepository.find(gameId);
        var round = session.getActiveRound();
        var deadline = new com.groupd.roborally.game.model.InteractiveChoiceDeadline(
                "a", round.getNextRegister(), java.time.Instant.now().minusSeconds(1));
        session.setChoiceDeadline(deadline);
        assertThrows(IllegalStateException.class,
                () -> games.chooseAction(gameId, "a", CardType.TURN_RIGHT, 1, deadline.expiresAt()));
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "expireChoice", gameId, session, round, deadline);
        assertEquals("a", games.getGameState(gameId, "b").timedOutChoicePlayerId());
        assertEquals(CardType.TURN_LEFT, games.getGameState(gameId, "b").timedOutChoiceCard());
        assertEquals(Direction.NORTH, session.getRobots().get("a").getDirection());
        assertTrue(games.getGameState(gameId, "b").pendingChoices().isEmpty());
        assertThrows(IllegalStateException.class,
                () -> games.chooseAction(gameId, "a", CardType.TURN_RIGHT, 1, deadline.expiresAt()));
    }

    @Test
    void expiredSandboxChoiceSelectsMoveOneAndReportsItToOtherPlayers() {
        beginInteractiveChoice(CardType.SANDBOX_ROUTINE);
        GameSession session = sessionRepository.find(gameId);
        var round = session.getActiveRound();
        var deadline = new com.groupd.roborally.game.model.InteractiveChoiceDeadline(
                "a", round.getNextRegister(), java.time.Instant.now().minusSeconds(1));
        session.setChoiceDeadline(deadline);
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "expireChoice", gameId, session, round, deadline);
        var state = games.getGameState(gameId, "b");
        assertEquals("a", state.timedOutChoicePlayerId());
        assertEquals(CardType.MOVE_1, state.timedOutChoiceCard());
        assertTrue(state.pendingChoices().isEmpty());
        assertThrows(IllegalStateException.class,
                () -> games.chooseAction(gameId, "a", CardType.MOVE_2, 1, deadline.expiresAt()));
    }

    @Test
    void programmingTimerStartsOnceAndEndsWhenEveryoneSubmits() {
        startedWith("a", "b", "c");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        var deadline = games.getGameState(gameId, "b").programmingDeadline();
        assertNotNull(deadline);
        assertEquals(deadline, games.getRecoverySnapshot(gameId, "c").state().programmingDeadline());
        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));
        assertEquals(deadline, games.getGameState(gameId, "a").programmingDeadline());
        games.submitPlayerRegisters(gameId, "c", programFromHand("c"));
        assertNull(games.getGameState(gameId, "a").programmingDeadline());
        assertEquals(2, games.getGameState(gameId, "a").round());
    }

    @Test
    void programmingTimeoutKeepsPrivateDraftAndShowsAutomaticallyFilledSlots() {
        startedWith("a", "b");
        games.getPlayerHand(gameId, "b");
        var mat = sessionRepository.find(gameId).getPlayerMat("b");
        SafeHands.replaceHand(mat);
        games.updateProgramDraft(gameId, "b", java.util.Arrays.asList(null, CardType.TURN_LEFT, null, CardType.TURN_RIGHT, null), 1);
        assertEquals(2, games.getGameState(gameId, "a").registerCounts().get("b"));
        assertEquals(java.util.Arrays.asList(null, CardType.TURN_LEFT, null, CardType.TURN_RIGHT, null),
                games.getRecoverySnapshot(gameId, "b").hand().draftRegisters());
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        var session = sessionRepository.find(gameId);
        var expired = java.time.Instant.now().minusSeconds(1);
        session.setProgrammingDeadline(expired);
        assertThrows(IllegalStateException.class, () -> games.updateProgramDraft(gameId, "b", java.util.Arrays.asList(null, null, null, null, null), 1));
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "expireProgramming", gameId, session, 1, expired);
        var privateHand = games.getRecoverySnapshot(gameId, "b").hand();
        assertEquals(List.of(0, 2, 4), privateHand.autoRegisterIndexes());
        assertEquals(CardType.TURN_LEFT, privateHand.autoProgram().get(1));
        assertEquals(CardType.TURN_RIGHT, privateHand.autoProgram().get(3));
        assertTrue(games.getRecoverySnapshot(gameId, "a").hand().autoProgram().isEmpty());
        assertNull(games.getGameState(gameId, "a").programmingDeadline());
    }

    @Test
    void programmingTimeoutFillsAllFiveRegistersWhenPlayerPlacedNoCards() {
        startedWith("a", "b");
        games.getPlayerHand(gameId, "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        var session = sessionRepository.find(gameId);
        var expired = java.time.Instant.now().minusSeconds(1);
        session.setProgrammingDeadline(expired);
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(games, "expireProgramming", gameId, session, 1, expired);
        var result = games.getRecoverySnapshot(gameId, "b").hand();
        assertEquals(List.of(0, 1, 2, 3, 4), result.autoRegisterIndexes());
        assertEquals(5, result.autoProgram().size());
        assertNull(session.getProgrammingDeadline());
    }

    @Test
    void privateDraftRejectsCardsNotInTheHandAndTooManyCopies() {
        startedWith("a", "b");
        games.getPlayerHand(gameId, "a");
        SafeHands.replaceHand(sessionRepository.find(gameId).getPlayerMat("a"));
        assertThrows(IllegalArgumentException.class, () -> games.updateProgramDraft(gameId, "a",
                java.util.Arrays.asList(CardType.MOVE_3, null, null, null, null), 1));
        assertThrows(IllegalArgumentException.class, () -> games.updateProgramDraft(gameId, "a",
                java.util.Arrays.asList(CardType.U_TURN, CardType.U_TURN, null, null, null), 1));
    }

    @BeforeEach
    void setUp() {
        when(rooms.createGameMap(org.mockito.ArgumentMatchers.any())).thenReturn(board);
    }

    private GameRoom createRoom(RoomStatus status, RoomPlayer... players) {
        GameRoom room = new GameRoom(gameId, "ABCDEF", players[0].playerId(), List.of(players), status);
        for (RoomPlayer player : players) {
            when(rooms.getRoom(gameId, player.playerId())).thenReturn(room);
        }
        return room;
    }

    private void startedWith(String... playerIds) {
        createRoom(RoomStatus.STARTED, Arrays.stream(playerIds)
                .map(id -> new RoomPlayer(id, id, 1))
                .toArray(RoomPlayer[]::new));
    }

    private ProgramSubmission programFromHand(String playerId) {
        games.getPlayerHand(gameId, playerId); // deals the hand
        // Only turn cards: they cannot move a robot off the board (it would reboot and
        // stop the round) or need a choice.
        return SafeHands.replaceHand(sessionRepository.find(gameId).getPlayerMat(playerId));
    }

    @Test
    void verifyGameMustHaveStarted() {
        createRoom(RoomStatus.WAITING, new RoomPlayer("a", "A", 1));

        var error = assertThrows(IllegalStateException.class, () -> games.getGameState(gameId, "a"));
        assertEquals("The game has not started yet.", error.getMessage());
    }

    @Test
    void verifyPlayersStartOnTheirChosenTileOrTheNextSpawnFacingEast() {
        createRoom(RoomStatus.STARTED,
                new RoomPlayer("a", "A", 1),
                new RoomPlayer("b", "B", 2, new Position(0, 2)));

        GameStateResultResponse state = games.getGameState(gameId, "a");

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
    void verifyMoreRobotsThanSpawnsCannotStart() {
        startedWith("a", "b", "c", "d");

        var error = assertThrows(IllegalStateException.class, () -> games.getGameState(gameId, "a"));
        assertTrue(error.getMessage().contains("max 3"), error.getMessage());
    }

    @Test
    void verifyHandIsDealtOnceAndRepeatedUntilLockedIn() {
        startedWith("a");

        PlayerHandResultResponse first = games.getPlayerHand(gameId, "a");
        PlayerHandResultResponse again = games.getPlayerHand(gameId, "a");

        assertEquals(9, first.cards().size());
        assertEquals(13, first.drawPileCount());
        assertEquals(0, first.discardPileCount());
        assertFalse(first.isLockedIn());
        assertEquals(first, again);
    }

    @Test
    void verifyLockedInPlayersSeeTheirRegistersInsteadOfAHand() {
        startedWith("a", "b");
        ProgramSubmission program = programFromHand("a");

        games.submitPlayerRegisters(gameId, "a", program);
        PlayerHandResultResponse hand = games.getPlayerHand(gameId, "a");

        assertTrue(hand.isLockedIn());
        assertEquals(List.of(), hand.cards());
        assertEquals(program.registers(), hand.lockedRegisters());
        assertEquals(4, hand.discardPileCount());
        assertEquals(List.of("a"), games.getGameState(gameId, "a").lockedInPlayerIds());
        assertEquals(1, games.getGameState(gameId, "a").round());

        var error = assertThrows(IllegalStateException.class,
                () -> games.submitPlayerRegisters(gameId, "a", program));
        assertEquals("Registers are already locked in for this round.", error.getMessage());
    }

    @Test
    void verifyRoundResolvesWhenTheLastPlayerLocksIn() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));

        GameStateResultResponse state = games.getGameState(gameId, "a");
        assertEquals(2, state.round());
        assertEquals(List.of(), state.lockedInPlayerIds());
        assertNotNull(state.lastResolution());
        assertEquals(1, state.lastResolution().round());
        assertEquals(List.of(1, 2, 3, 4, 5),
                state.lastResolution().steps().stream().map(step -> step.registerNumber()).toList());
        assertEquals(2, state.lastResolution().startingRobots().size());

        // Played and unplayed cards are all in the discard pile for the next deal.
        games.finishActivation(gameId, "a", 2);
        PlayerHandResultResponse next = games.getPlayerHand(gameId, "a");
        assertFalse(next.isLockedIn());
        assertEquals(9, next.cards().size());
        assertEquals(11, next.discardPileCount());
        assertEquals(4, next.drawPileCount());
    }

    @Test
    void verifyTheNextHandIsDealtOnlyOnceThePlayersActivationIsFinished() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));

        assertEquals(List.of(), games.getPlayerHand(gameId, "a").cards());
        assertEquals(List.of(), games.getRecoverySnapshot(gameId, "a").hand().cards());
        assertThrows(IllegalStateException.class, () -> games.finishActivation(gameId, "a", 1));

        games.finishActivation(gameId, "a", 2);
        assertEquals(9, games.getPlayerHand(gameId, "a").cards().size());
        assertEquals(List.of(), games.getPlayerHand(gameId, "b").cards());
    }

    @Test
    void verifySubmissionsMustBeFiveRealCardsFromADealtHand() {
        startedWith("a");
        List<CardType> withNull = new ArrayList<>(List.of(
                CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));
        withNull.add(null);

        assertThrows(IllegalArgumentException.class,
                () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(List.of(CardType.MOVE_1))));
        assertThrows(IllegalArgumentException.class,
                () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(withNull)));

        var noHand = assertThrows(IllegalStateException.class, () -> games.submitPlayerRegisters(gameId, "a",
                new ProgramSubmission(
                        List.of(CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1))));
        assertEquals("No hand has been dealt yet.", noHand.getMessage());
    }

    @Test
    void verifyCardsThatWereNotDealtAreRejected() {
        startedWith("a");
        List<CardType> hand = games.getPlayerHand(gameId, "a").cards();
        CardType notDealt = Arrays.stream(CardType.values()).filter(card -> !hand.contains(card)).findFirst()
                .orElseThrow();
        List<CardType> program = new ArrayList<>(hand.subList(0, 4));
        program.add(notDealt);

        assertThrows(IllegalArgumentException.class,
                () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(program)));
        assertFalse(games.getPlayerHand(gameId, "a").isLockedIn());
    }

    @Test
    void verifyLeavingPlayerWhoWasBeingWaitedOnTriggersResolution() {
        startedWith("a", "b", "c");
        games.getPlayerHand(gameId, "b"); // session exists with every player
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        games.submitPlayerRegisters(gameId, "c", programFromHand("c"));

        games.removePlayer(gameId, "b");

        GameStateResultResponse state = games.getGameState(gameId, "a");
        assertEquals(2, state.round());
        assertFalse(state.stopped());
        assertEquals(List.of("a", "c"), state.robots().stream().map(r -> r.playerId()).toList());
    }

    @Test
    void verifyTheRaceStopsWhenFewerThanTwoPlayersAreLeft() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        games.removePlayer(gameId, "b");

        GameStateResultResponse state = games.getGameState(gameId, "a");
        assertTrue(state.stopped());
        assertNull(state.winner());
        assertEquals(1, state.round());
        assertThrows(IllegalStateException.class, () -> games.getPlayerHand(gameId, "a"));
        assertThrows(IllegalStateException.class, () -> games.submitPlayerRegisters(gameId, "a", new ProgramSubmission(
                List.of(CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1))));
        // A stopped race stays stopped.
        games.removePlayer(gameId, "a");
        assertTrue(games.getGameState(gameId, "a").stopped());
    }

    @Test
    void verifyARaceNobodyOpenedYetIsStoppedWhenTooFewPlayersAreLeft() {
        RoomPlayer a = new RoomPlayer("a", "a", 1);
        GameRoom alone = new GameRoom(gameId, "ABCDEF", "a", List.of(a), RoomStatus.STARTED);
        when(rooms.getRoom(gameId, "a")).thenReturn(alone);
        when(rooms.getRoomByGameId(gameId)).thenReturn(alone);

        games.removePlayer(gameId, "b");

        assertTrue(games.getGameState(gameId, "a").stopped());
    }

    @Test
    void verifyRemovingWithoutASessionLeavesRoomsThatCanStillRaceAlone() {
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

        assertFalse(games.getGameState(gameId, "a").stopped());
    }

    @Test
    void verifyLeavingWhileOthersAreStillProgrammingDoesNotResolve() {
        startedWith("a", "b", "c");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        games.removePlayer(gameId, "b");

        assertEquals(1, games.getGameState(gameId, "a").round());
    }

    @Test
    void verifyRemovingFromAGameWithoutASessionIsANoOp() {
        games.removePlayer(UUID.randomUUID(), "anyone");
    }

    @Test
    void endingTheGameDiscardsItsSession() {
        startedWith("a", "b");
        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));
        games.submitPlayerRegisters(gameId, "b", programFromHand("b"));
        assertEquals(2, games.getGameState(gameId, "a").round());

        games.endGame(gameId);

        assertEquals(1, games.getGameState(gameId, "a").round());
    }

    @Test
    void readinessInitializesTheSessionAndRequiresCurrentMembership() {
        startedWith("a");
        when(rooms.getRoom(gameId, "ghost")).thenThrow(new IllegalStateException("not a member"));

        games.markPlayerReady(gameId.toString(), "a", true);
        assertThrows(IllegalStateException.class, () -> games.markPlayerReady(gameId.toString(), "ghost", true));
        assertThrows(IllegalArgumentException.class, () -> games.markPlayerReady("not-a-uuid", "a", true));
    }

    @Test
    void verifySessionsAreKeptPerGame() {
        startedWith("a");
        UUID otherGame = UUID.randomUUID();
        GameRoom other = new GameRoom(otherGame, "GHJKLM", "a", List.of(new RoomPlayer("a", "A", 1)),
                RoomStatus.STARTED);
        when(rooms.getRoom(otherGame, "a")).thenReturn(other);

        games.submitPlayerRegisters(gameId, "a", programFromHand("a"));

        assertEquals(2, games.getGameState(gameId, "a").round());
        assertEquals(1, games.getGameState(otherGame, "a").round());
        assertNotEquals(games.getGameState(gameId, "a").gameId(), games.getGameState(otherGame, "a").gameId());
    }
}
