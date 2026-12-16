package com.groupd.roborally.game.service;

import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.InteractiveChoiceDeadline;
import com.groupd.roborally.game.model.PauseVoteStatus;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;
import com.groupd.roborally.game.service.engine.GameEngine;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.service.RoomCoordinator;
import com.groupd.roborally.room.service.RoomService;
import com.groupd.roborally.support.SafeHands;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PauseGameTests {

    private final UUID gameId = UUID.randomUUID();
    private final RoomService roomService = mock(RoomService.class);
    private final GameEventPublisher eventPublisher = mock(GameEventPublisher.class);
    private final RoomCoordinator coordinator = new RoomCoordinator();
    private final PlayerPresenceService presenceService = mock(PlayerPresenceService.class);
    private InMemoryGameSessionRepository sessionRepository;
    private GameApplicationService gameService;
    private GameMap board;
    private GameRoom room;

    @BeforeEach
    void setUp() {
        sessionRepository = new InMemoryGameSessionRepository();
        gameService = new GameApplicationService(
                roomService, eventPublisher, sessionRepository, new GameEngine(), coordinator, null, null, presenceService);
        board = new GameMap(
                5,
                5,
                List.of(Tile.createCheckpoint(4, 4, 1), Tile.createCheckpoint(4, 3, 2)),
                List.of(new Position(0, 0), new Position(0, 1), new Position(0, 2)));
        room = new GameRoom(
                gameId,
                "ABCDEF",
                "p1",
                List.of(
                        new RoomPlayer("p1", "Alice", 1, new Position(0, 0), "BotA"),
                        new RoomPlayer("p2", "Bob", 2, new Position(0, 1), "BotB"),
                        new RoomPlayer("p3", "Carol", 3, new Position(0, 2), "BotC")),
                RoomStatus.STARTED,
                false,
                "starter",
                3);
        when(roomService.getRoom(eq(gameId), anyString())).thenReturn(room);
        when(roomService.getRoomByGameId(gameId)).thenReturn(room);
        when(roomService.createGameMap(room)).thenReturn(board);
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of());
    }

    @Test
    void pauseVoteOpensWithProposedResumeTimeAndRequesterCountingAsYes() {
        Instant scheduled = Instant.now().plus(Duration.ofMinutes(10));
        gameService.requestPause(gameId, "p1", scheduled);

        var state = gameService.getGameState(gameId, "p1");
        assertNotNull(state.pauseState());
        assertEquals(PauseVoteStatus.OPEN, state.pauseState().status());
        assertEquals("p1", state.pauseState().requestedByPlayerId());
        assertEquals(Boolean.TRUE, state.pauseState().votes().get("p1"));
        assertEquals(scheduled.toEpochMilli(), state.pauseState().requestedResumeAtEpochMs());
        assertNotNull(state.pauseState().voteEndsAtEpochMs());

        var duplicate = assertThrows(IllegalStateException.class, () -> gameService.requestPause(gameId, "p2"));
        assertEquals("A pause vote is already open.", duplicate.getMessage());

        // Past resume times are rejected.
        gameService.castPauseVote(gameId, "p2", false);
        gameService.castPauseVote(gameId, "p3", false);
        assertThrows(IllegalArgumentException.class,
                () -> gameService.requestPause(gameId, "p1", Instant.now().minusSeconds(10)));
    }

    @Test
    void pauseVotePassesBlocksGameplayAllowsOnlyHostToProlongAndResumesWhenAllPlayersReady() {
        gameService.getPlayerHand(gameId, "p1");
        gameService.getPlayerHand(gameId, "p2");
        gameService.getPlayerHand(gameId, "p3");

        Instant scheduled = Instant.now().plus(Duration.ofMinutes(5));
        gameService.requestPause(gameId, "p1", scheduled); // 1 of 3 yes
        gameService.castPauseVote(gameId, "p2", true); // 2 of 3 yes (> 50%)

        var pausedState = gameService.getGameState(gameId, "p1");
        assertEquals(PauseVoteStatus.PASSED, pausedState.pauseState().status());
        assertTrue(pausedState.pauseState().pausedInCurrentRound());
        assertEquals(scheduled.toEpochMilli(), pausedState.pauseState().pauseEndsAtEpochMs());

        // Only the host can prolong the pause.
        Instant prolonged = scheduled.plus(Duration.ofMinutes(5));
        assertThrows(IllegalStateException.class, () -> gameService.prolongPause(gameId, "p2", prolonged));
        assertThrows(IllegalArgumentException.class,
                () -> gameService.prolongPause(gameId, "p1", scheduled.minusSeconds(30)));
        gameService.prolongPause(gameId, "p1", prolonged);
        assertEquals(prolonged.toEpochMilli(), gameService.getGameState(gameId, "p1").pauseState().pauseEndsAtEpochMs());

        // While paused, players cannot submit registers, choose actions, or mark programming readiness.
        assertThrows(IllegalStateException.class, () -> gameService.submitPlayerRegisters(
                gameId, "p1", new ProgramSubmission(List.of(
                        CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1), 1)));
        assertThrows(IllegalStateException.class, () -> gameService.chooseAction(gameId, "p1", CardType.TURN_LEFT, 1));
        assertThrows(IllegalStateException.class, () -> gameService.chooseRebootDirection(gameId, "p1", Direction.NORTH, 1));
        assertThrows(IllegalStateException.class, () -> gameService.markPlayerReady(gameId.toString(), "p1", true, 1));

        // Disconnected player timeout does not auto-play while paused.
        gameService.handleDisconnectedPlayerTimeout(gameId, "p3");
        assertTrue(gameService.getGameState(gameId, "p1").lockedInPlayerIds().isEmpty());

        // Mark all players ready to resume -> resumes immediately.
        gameService.setResumeReady(gameId, "p1", true);
        gameService.setResumeReady(gameId, "p2", true);
        assertEquals(PauseVoteStatus.PASSED, gameService.getGameState(gameId, "p1").pauseState().status());

        gameService.setResumeReady(gameId, "p3", true);
        var resumedState = gameService.getGameState(gameId, "p1");
        assertEquals(PauseVoteStatus.RESUMED, resumedState.pauseState().status());
        assertTrue(resumedState.pauseState().pausedInCurrentRound());

        // Cannot pause a second time in the same round.
        var oncePerRound = assertThrows(IllegalStateException.class, () -> gameService.requestPause(gameId, "p2"));
        assertEquals("The game can only be paused once per round.", oncePerRound.getMessage());

        // Advance to round 2 -> pause is allowed again in the new round.
        GameSession session = sessionRepository.find(gameId);
        gameService.submitPlayerRegisters(gameId, "p1", SafeHands.replaceHand(session.getPlayerMat("p1")));
        gameService.submitPlayerRegisters(gameId, "p2", SafeHands.replaceHand(session.getPlayerMat("p2")));
        gameService.submitPlayerRegisters(gameId, "p3", SafeHands.replaceHand(session.getPlayerMat("p3")));
        assertEquals(2, gameService.getGameState(gameId, "p1").round());

        assertDoesNotThrow(() -> gameService.requestPause(gameId, "p1"));
        assertEquals(PauseVoteStatus.OPEN, gameService.getGameState(gameId, "p1").pauseState().status());
    }

    @Test
    void approvedPauseWaitsForTheInteractiveChoiceAndTheFinalActivationPlayback() {
        gameService.getGameState(gameId, "p1");
        GameSession session = sessionRepository.find(gameId);
        var interactiveProgram = List.of(CardType.WEASEL_ROUTINE, CardType.TURN_LEFT, CardType.TURN_RIGHT,
                CardType.TURN_LEFT, CardType.TURN_RIGHT);
        session.getPlayerMat("p1").getCurrentHand().addAll(Card.allOf(interactiveProgram));
        gameService.submitPlayerRegisters(gameId, "p1", new ProgramSubmission(interactiveProgram, 1));
        gameService.submitPlayerRegisters(gameId, "p2", SafeHands.replaceHand(session.getPlayerMat("p2")));
        gameService.submitPlayerRegisters(gameId, "p3", SafeHands.replaceHand(session.getPlayerMat("p3")));
        var choice = gameService.getGameState(gameId, "p1").pendingChoices().getFirst();

        Instant scheduled = Instant.now().plus(Duration.ofMinutes(5));
        gameService.requestPause(gameId, "p1", scheduled);
        gameService.castPauseVote(gameId, "p2", true);
        assertEquals(PauseVoteStatus.PENDING_ACTIVATION, session.getPauseState().getStatus());
        assertNull(session.getPauseState().getPauseEndsAt());
        assertThrows(IllegalStateException.class, () -> gameService.requestPause(gameId, "p3"));
        gameService.tickPauseTimers(gameId, scheduled);
        assertFalse(session.isPaused());
        gameService.startChoiceTimer(gameId, "p1", choice.presentationId());
        var deadline = gameService.getGameState(gameId, "p1").pendingChoices().getFirst().deadline();
        gameService.chooseAction(gameId, "p1", CardType.TURN_RIGHT, 1, deadline);
        assertEquals(2, session.getRound());
        assertEquals(PauseVoteStatus.PENDING_ACTIVATION, session.getPauseState().getStatus());

        gameService.finishActivation(gameId, "p1", 2);
        assertThrows(IllegalStateException.class, () -> gameService.updateProgramDraft(gameId, "p1", SafeHands.PROGRAM, 2));
        gameService.finishActivation(gameId, "p2", 2);
        assertFalse(session.isPaused());
        gameService.finishActivation(gameId, "p3", 2);
        var paused = gameService.getGameState(gameId, "p1").pauseState();
        assertEquals(PauseVoteStatus.PASSED, paused.status());
        assertEquals(2, paused.round());
        assertTrue(paused.pausedInCurrentRound());
        assertEquals(scheduled.toEpochMilli(), paused.pauseEndsAtEpochMs());
    }

    @Test
    void anOpenVoteSurvivesTheRoundTransitionAndPendingPauseHasABoundedWait() {
        gameService.requestPause(gameId, "p1");
        GameSession session = sessionRepository.find(gameId);
        for (String player : List.of("p1", "p2", "p3")) {
            gameService.submitPlayerRegisters(gameId, player, SafeHands.replaceHand(session.getPlayerMat(player)));
        }
        assertEquals(2, session.getRound());
        assertEquals(PauseVoteStatus.OPEN, session.getPauseState().getStatus());

        gameService.castPauseVote(gameId, "p2", true);
        assertEquals(PauseVoteStatus.PENDING_ACTIVATION, session.getPauseState().getStatus());
        gameService.tickPauseTimers(gameId, Instant.now().plusSeconds(61));
        assertTrue(session.isPaused());
    }

    @Test
    void hostCanResumeEarlyAndKicksAbsentPlayersWhileNonHostOrTooFewPlayersAreRejected() {
        gameService.getGameState(gameId, "p1");
        gameService.requestPause(gameId, "p1", Instant.now().plus(Duration.ofMinutes(10)));
        gameService.castPauseVote(gameId, "p2", true);
        assertEquals(PauseVoteStatus.PASSED, gameService.getGameState(gameId, "p1").pauseState().status());

        // Non-host cannot resume early.
        assertThrows(IllegalStateException.class, () -> gameService.resumePauseEarly(gameId, "p2"));

        // With fewer than 2 players rejoined/ready (p2 & p3 disconnected), host cannot resume early.
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of("p2", "p3"));
        assertThrows(IllegalStateException.class, () -> gameService.resumePauseEarly(gameId, "p1"));

        // When p2 rejoins (only p3 is disconnected), host resumes early and p3 is kicked.
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of("p3"));
        gameService.resumePauseEarly(gameId, "p1");

        verify(roomService).kickAbsentPlayer(gameId, "p3", KickReason.INACTIVE);
        var resumedState = gameService.getGameState(gameId, "p1");
        assertEquals(PauseVoteStatus.RESUMED, resumedState.pauseState().status());
        assertEquals(List.of("p1", "p2"), resumedState.robots().stream().map(r -> r.playerId()).toList());
    }

    @Test
    void scheduledResumeResumesWithTwoOrMorePlayersAndKicksAbsentOnes() {
        gameService.getGameState(gameId, "p1");
        GameSession session = sessionRepository.find(gameId);

        Instant t0 = Instant.now();
        Instant scheduled = t0.plus(Duration.ofMinutes(5));
        session.setProgrammingDeadline(t0.plusSeconds(30));
        session.startChoiceTimer(Duration.ofSeconds(20), t0);

        Instant t10 = t0.plusSeconds(10);
        session.requestPause("p1", Set.of(), t10, scheduled);
        session.castPauseVote("p2", true, Set.of(), t10);
        assertTrue(session.isPaused());
        assertNull(session.getProgrammingDeadline());

        // Timers remain frozen during pause.
        assertEquals(20_000L, session.getProgrammingTimerRemainingMs(t10.plusSeconds(90)));
        assertEquals(10_000L, session.getChoiceTimerRemainingMs(t10.plusSeconds(90)));

        // At scheduled resume time, p3 has not rejoined (disconnected), while p1 and p2 are present (2 >= 2).
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of("p3"));
        gameService.tickPauseTimers(gameId, scheduled);

        verify(roomService).kickAbsentPlayer(gameId, "p3", KickReason.INACTIVE);
        verify(roomService, never()).deleteRoom(gameId);
        assertFalse(session.isPaused());
        assertEquals(scheduled.plusSeconds(20), session.getProgrammingDeadline());
        assertEquals(PauseVoteStatus.RESUMED, session.getPauseState().getStatus());
        assertEquals(Set.of("p1", "p2"), session.getRobots().keySet());

        // Stopped timers continue from their preserved remaining time after resume.
        assertEquals(20_000L, session.getProgrammingTimerRemainingMs(scheduled));
        assertEquals(10_000L, session.getChoiceTimerRemainingMs(scheduled));
        assertEquals(15_000L, session.getProgrammingTimerRemainingMs(scheduled.plusSeconds(5)));
        assertEquals(5_000L, session.getChoiceTimerRemainingMs(scheduled.plusSeconds(5)));
    }

    @Test
    void scheduledResumeDeletesGameWhenFewerThanTwoPlayersRejoinOnTime() {
        gameService.getGameState(gameId, "p1");
        GameSession session = sessionRepository.find(gameId);

        Instant t0 = Instant.now();
        Instant scheduled = t0.plus(Duration.ofMinutes(5));
        session.requestPause("p1", Set.of(), t0, scheduled);
        session.castPauseVote("p2", true, Set.of(), t0);
        assertTrue(session.isPaused());

        // Only 1 player (p1) is connected when the scheduled time arrives -> fewer than 2 -> delete game!
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of("p2", "p3"));
        gameService.tickPauseTimers(gameId, scheduled);

        verify(roomService).deleteRoom(gameId);
        assertNull(sessionRepository.find(gameId));
    }

    @Test
    void pauseVoteFailsWhenMajorityCannotBeReachedOrAfter15Seconds() {
        gameService.requestPause(gameId, "p1"); // 1 yes
        gameService.castPauseVote(gameId, "p2", false); // 1 no
        assertEquals(PauseVoteStatus.OPEN, gameService.getGameState(gameId, "p1").pauseState().status());

        gameService.castPauseVote(gameId, "p3", false); // 2 no -> impossible to get > 1.5 yes
        var failedState = gameService.getGameState(gameId, "p1");
        assertEquals(PauseVoteStatus.FAILED, failedState.pauseState().status());
        assertFalse(failedState.pauseState().pausedInCurrentRound());

        // Test 15-second expiration when not enough players vote yes:
        GameSession session = sessionRepository.find(gameId);
        Instant t0 = Instant.now();
        session.requestPause("p1", Set.of(), t0);
        assertEquals(PauseVoteStatus.OPEN, session.getPauseState().getStatus());

        assertTrue(session.tickPauseTimers(Set.of(), t0.plusSeconds(15)));
        assertEquals(PauseVoteStatus.FAILED, session.getPauseState().getStatus());
    }

    @Test
    void scheduledResumeDeletesGameWhenZeroPlayersRejoinOnTime() {
        gameService.getGameState(gameId, "p1");
        GameSession session = sessionRepository.find(gameId);

        Instant t0 = Instant.now();
        Instant scheduled = t0.plus(Duration.ofMinutes(5));
        session.requestPause("p1", Set.of(), t0, scheduled);
        session.castPauseVote("p2", true, Set.of(), t0);
        assertTrue(session.isPaused());

        // Zero players rejoined when scheduled time arrives -> delete game and room.
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of("p1", "p2", "p3"));
        gameService.tickPauseTimers(gameId, scheduled);

        verify(roomService).deleteRoom(gameId);
        assertNull(sessionRepository.find(gameId));
    }

    @Test
    void hostEarlyResumeWhenAllConnectedKicksPlayersWhoDidNotMarkReady() {
        gameService.getGameState(gameId, "p1");
        gameService.requestPause(gameId, "p1", Instant.now().plus(Duration.ofMinutes(10)));
        gameService.castPauseVote(gameId, "p2", true);
        assertEquals(PauseVoteStatus.PASSED, gameService.getGameState(gameId, "p1").pauseState().status());

        // All players are connected, but only p1 (host) and p2 marked ready; p3 did not.
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of());
        gameService.setResumeReady(gameId, "p1", true);
        gameService.setResumeReady(gameId, "p2", true);

        gameService.resumePauseEarly(gameId, "p1");

        verify(roomService).kickAbsentPlayer(gameId, "p3", KickReason.INACTIVE);
        var resumedState = gameService.getGameState(gameId, "p1");
        assertEquals(PauseVoteStatus.RESUMED, resumedState.pauseState().status());
        assertEquals(List.of("p1", "p2"), resumedState.robots().stream().map(r -> r.playerId()).toList());
    }

    @Test
    void pauseVoteMajorityCountsOnlyConnectedPlayersAndDisconnectedPlayerBlocksEarlyAllReadyResume() {
        gameService.getGameState(gameId, "p1");

        // p3 is disconnected, so only 2 players (p1, p2) are connected; majority of 2 requires 2 yes votes.
        when(presenceService.getDisconnectedPlayers(gameId)).thenReturn(List.of("p3"));
        gameService.requestPause(gameId, "p1", Instant.now().plus(Duration.ofMinutes(5)));
        assertEquals(PauseVoteStatus.OPEN, gameService.getGameState(gameId, "p1").pauseState().status());

        gameService.castPauseVote(gameId, "p2", true);
        assertEquals(PauseVoteStatus.PASSED, gameService.getGameState(gameId, "p1").pauseState().status());

        // Toggling ready off removes player from ready list, and p1+p2 ready cannot auto-resume while p3 is disconnected.
        gameService.setResumeReady(gameId, "p1", true);
        gameService.setResumeReady(gameId, "p1", false);
        assertFalse(gameService.getGameState(gameId, "p1").pauseState().resumeReadyPlayerIds().contains("p1"));

        gameService.setResumeReady(gameId, "p1", true);
        gameService.setResumeReady(gameId, "p2", true);
        assertEquals(PauseVoteStatus.PASSED, gameService.getGameState(gameId, "p1").pauseState().status());
    }

    @Test
    void trainingModeAllowsSinglePlayerPauseResumeEarlyAutoResumeAndDeletesWhenZeroConnected() {
        UUID soloGameId = UUID.randomUUID();
        GameRoom soloRoom = new GameRoom(
                soloGameId,
                "SOLO01",
                "solo",
                List.of(new RoomPlayer("solo", "Solo", 1, new Position(0, 0), "BotSolo")),
                RoomStatus.STARTED,
                true,
                "starter",
                1);
        when(roomService.getRoom(eq(soloGameId), anyString())).thenReturn(soloRoom);
        when(roomService.getRoomByGameId(soloGameId)).thenReturn(soloRoom);
        when(roomService.createGameMap(soloRoom)).thenReturn(board);
        when(presenceService.getDisconnectedPlayers(soloGameId)).thenReturn(List.of());

        // Solo requester counts as 1/1 (>50%), so pause passes immediately and host can resume early with 1 player.
        gameService.getGameState(soloGameId, "solo");
        Instant scheduled = Instant.now().plus(Duration.ofMinutes(5));
        gameService.requestPause(soloGameId, "solo", scheduled);
        assertEquals(PauseVoteStatus.PASSED, gameService.getGameState(soloGameId, "solo").pauseState().status());

        gameService.resumePauseEarly(soloGameId, "solo");
        assertEquals(PauseVoteStatus.RESUMED, gameService.getGameState(soloGameId, "solo").pauseState().status());
        verify(roomService, never()).kickAbsentPlayer(eq(soloGameId), anyString(), any());

        // Advance to round 2 and test scheduled auto-delete when 0 players are connected.
        GameSession soloSession = sessionRepository.find(soloGameId);
        gameService.submitPlayerRegisters(soloGameId, "solo", SafeHands.replaceHand(soloSession.getPlayerMat("solo")));
        assertEquals(2, gameService.getGameState(soloGameId, "solo").round());
        gameService.finishActivation(soloGameId, "solo", 2);

        Instant t0 = Instant.now();
        Instant round2Schedule = t0.plus(Duration.ofMinutes(3));
        soloSession.requestPause("solo", Set.of(), t0, round2Schedule);
        assertTrue(soloSession.isPaused());

        when(presenceService.getDisconnectedPlayers(soloGameId)).thenReturn(List.of("solo"));
        gameService.tickPauseTimers(soloGameId, round2Schedule);
        verify(roomService).deleteRoom(soloGameId);
        assertNull(sessionRepository.find(soloGameId));
    }

    @Test
    void pauseFreezesAndRestoresInteractiveChoiceDeadlineRemainingTime() {
        gameService.getGameState(gameId, "p1");
        GameSession session = sessionRepository.find(gameId);

        Instant t0 = Instant.now();
        // Start a 15-second US70 interactive choice deadline for p1 on register 2.
        InteractiveChoiceDeadline initialDeadline = InteractiveChoiceDeadline.start("p1", 2, t0);
        session.setChoiceDeadline(initialDeadline);

        // Pause passes 6 seconds later -> 9 seconds remain, and live choiceDeadline is cleared while paused.
        Instant t6 = t0.plusSeconds(6);
        Instant scheduledResume = t6.plus(Duration.ofMinutes(5));
        session.requestPause("p1", Set.of(), t6, scheduledResume);
        session.castPauseVote("p2", true, Set.of(), t6);

        assertTrue(session.isPaused());
        assertNull(session.getChoiceDeadline(), "Live interactive choice deadline must pause while game is paused");

        // Resuming 2 minutes later restores the exact 9 seconds remaining from the new resume instant.
        Instant resumedAt = t6.plus(Duration.ofMinutes(2));
        session.resumeFromPause(resumedAt);

        assertFalse(session.isPaused());
        InteractiveChoiceDeadline restored = session.getChoiceDeadline();
        assertNotNull(restored);
        assertEquals("p1", restored.playerId());
        assertEquals(2, restored.registerNumber());
        assertEquals(resumedAt.plusSeconds(9), restored.expiresAt());
    }

    @Test
    void openingPauseVoteFreezesSpecialCardChoiceTimerAndRestoresItOnFailedVote() {
        gameService.getGameState(gameId, "p1");
        GameSession session = sessionRepository.find(gameId);

        Instant t0 = Instant.now();
        InteractiveChoiceDeadline initialDeadline = InteractiveChoiceDeadline.start("p1", 1, t0);
        session.setChoiceDeadline(initialDeadline);

        // 5 seconds in (10s left), p1 opens a pause vote -> choice timer freezes immediately while vote is OPEN.
        Instant t5 = t0.plusSeconds(5);
        session.requestPause("p1", Set.of(), t5, t5.plus(Duration.ofMinutes(5)));
        assertEquals(PauseVoteStatus.OPEN, session.getPauseState().getStatus());
        assertNull(session.getChoiceDeadline(), "Choice timer must freeze immediately while a pause vote is open");

        // While the vote is OPEN, choice submissions and timer starts are blocked.
        assertThrows(IllegalStateException.class,
                () -> gameService.chooseAction(gameId, "p1", CardType.TURN_LEFT, 1));
        assertThrows(IllegalStateException.class,
                () -> gameService.startChoiceTimer(gameId, "p1", UUID.randomUUID()));

        // 7 seconds later (t12), p2 and p3 vote NO -> vote FAILS and the exact 10 seconds remaining are restored!
        Instant t12 = t5.plusSeconds(7);
        session.castPauseVote("p2", false, Set.of(), t12);
        session.castPauseVote("p3", false, Set.of(), t12);
        assertEquals(PauseVoteStatus.FAILED, session.getPauseState().getStatus());
        assertNotNull(session.getChoiceDeadline());
        assertEquals(t12.plusSeconds(10), session.getChoiceDeadline().expiresAt());
    }

    @Test
    void kickingAbsentChoiceOwnerOnPauseResumeClearsStaleFrozenChoiceAndAdvancesToNextPlayerChoice() {
        gameService.getPlayerHand(gameId, "p1");
        gameService.getPlayerHand(gameId, "p2");
        gameService.getPlayerHand(gameId, "p3");
        GameSession session = sessionRepository.find(gameId);

        // Put Weasel Routine in register 1 for p1 and p2 (turns only afterwards so no robot reboots), and turns for p3.
        List<CardType> weaselProgram = List.of(
                CardType.WEASEL_ROUTINE, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        List<CardType> safeProgram = List.of(
                CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        for (String pid : List.of("p1", "p2")) {
            session.getPlayerMat(pid).getCurrentHand().clear();
            session.getPlayerMat(pid).getCurrentHand().addAll(com.groupd.roborally.game.model.Card.allOf(weaselProgram));
        }
        session.getPlayerMat("p3").getCurrentHand().clear();
        session.getPlayerMat("p3").getCurrentHand().addAll(com.groupd.roborally.game.model.Card.allOf(safeProgram));

        gameService.submitPlayerRegisters(gameId, "p1", new ProgramSubmission(weaselProgram, 1));
        gameService.submitPlayerRegisters(gameId, "p2", new ProgramSubmission(weaselProgram, 1));
        gameService.submitPlayerRegisters(gameId, "p3", new ProgramSubmission(safeProgram, 1));

        // Round pauses mid-register 1 waiting on p1's Weasel Routine choice.
        var midTurnState = gameService.getGameState(gameId, "p1");
        assertEquals(1, midTurnState.pendingChoices().size());
        String firstChooser = midTurnState.pendingChoices().getFirst().playerId();
        UUID presentationId = midTurnState.pendingChoices().getFirst().presentationId();
        assertNotNull(presentationId);
        gameService.startChoiceTimer(gameId, firstChooser, presentationId);
        assertNotNull(session.getChoiceDeadline());
        assertEquals(firstChooser, session.getChoiceDeadline().playerId());

        // Opening a pause vote freezes firstChooser's choice timer while the vote is OPEN.
        Instant scheduled = Instant.now().plus(Duration.ofMinutes(5));
        gameService.requestPause(gameId, "p2", scheduled);
        assertEquals(PauseVoteStatus.OPEN, session.getPauseState().getStatus());
        assertNull(session.getChoiceDeadline());

        // Approving the pause during activation enters PENDING_ACTIVATION and unfreezes the choice timer
        // so the player can finish their choice before activation completes and the pause begins.
        gameService.castPauseVote(gameId, "p3", true);
        assertEquals(PauseVoteStatus.PENDING_ACTIVATION, session.getPauseState().getStatus());
        assertFalse(session.isPaused());
        assertNotNull(session.getChoiceDeadline());
        assertEquals(firstChooser, session.getChoiceDeadline().playerId());

        // Removing the choice owner clears their choice deadline cleanly and advances to the next Weasel chooser.
        gameService.removePlayer(gameId, firstChooser);
        assertTrue(session.getChoiceDeadline() == null || !firstChooser.equals(session.getChoiceDeadline().playerId()));
        var nextState = gameService.getGameState(gameId, "p3");
        if (!nextState.pendingChoices().isEmpty()) {
            assertNotEquals(firstChooser, nextState.pendingChoices().getFirst().playerId());
            assertNotNull(nextState.pendingChoices().getFirst().presentationId());
        }
    }

    @Test
    void removingChoiceOwnerDuringOpenPauseVoteClearsFrozenChoiceDeadline() {
        gameService.getPlayerHand(gameId, "p1");
        gameService.getPlayerHand(gameId, "p2");
        gameService.getPlayerHand(gameId, "p3");
        GameSession session = sessionRepository.find(gameId);

        List<CardType> weaselProgram = List.of(
                CardType.WEASEL_ROUTINE, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        List<CardType> safeProgram = List.of(
                CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        for (String pid : List.of("p1", "p2")) {
            session.getPlayerMat(pid).getCurrentHand().clear();
            session.getPlayerMat(pid).getCurrentHand().addAll(Card.allOf(weaselProgram));
        }
        session.getPlayerMat("p3").getCurrentHand().clear();
        session.getPlayerMat("p3").getCurrentHand().addAll(Card.allOf(safeProgram));

        gameService.submitPlayerRegisters(gameId, "p1", new ProgramSubmission(weaselProgram, 1));
        gameService.submitPlayerRegisters(gameId, "p2", new ProgramSubmission(weaselProgram, 1));
        gameService.submitPlayerRegisters(gameId, "p3", new ProgramSubmission(safeProgram, 1));

        var midTurnState = gameService.getGameState(gameId, "p1");
        String firstChooser = midTurnState.pendingChoices().getFirst().playerId();
        UUID presentationId = midTurnState.pendingChoices().getFirst().presentationId();
        gameService.startChoiceTimer(gameId, firstChooser, presentationId);
        assertNotNull(session.getChoiceDeadline());

        // Pause vote freezes firstChooser's choice deadline; removing firstChooser must drop that frozen deadline.
        gameService.requestPause(gameId, "p3", Instant.now().plus(Duration.ofMinutes(5)));
        assertEquals(PauseVoteStatus.OPEN, session.getPauseState().getStatus());
        assertNull(session.getChoiceDeadline());

        gameService.removePlayer(gameId, firstChooser);

        // Even after the remaining player votes No (failing the vote), the removed player's deadline is not restored.
        String otherPlayer = firstChooser.equals("p1") ? "p2" : "p1";
        gameService.castPauseVote(gameId, otherPlayer, false);
        assertTrue(session.getChoiceDeadline() == null || !firstChooser.equals(session.getChoiceDeadline().playerId()));
        var nextState = gameService.getGameState(gameId, "p3");
        if (!nextState.pendingChoices().isEmpty()) {
            assertNotEquals(firstChooser, nextState.pendingChoices().getFirst().playerId());
            assertNotNull(nextState.pendingChoices().getFirst().presentationId());
        }
    }
}
