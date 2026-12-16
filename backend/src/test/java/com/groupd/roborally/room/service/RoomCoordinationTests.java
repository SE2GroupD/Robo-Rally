package com.groupd.roborally.room.service;

import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;
import com.groupd.roborally.support.SafeHands;
import com.groupd.roborally.game.service.GameApplicationService;
import com.groupd.roborally.game.service.ProgramSubmission;
import com.groupd.roborally.game.service.engine.GameEngine;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.room.exception.PlayerKickedException;
import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.PublicRoomStatus;
import com.groupd.roborally.support.InMemoryFinishedPublicRoomRepository;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static com.groupd.roborally.room.service.RoomCoordinatorTests.await;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RoomCoordinationTests {
    private final RoomCoordinator coordinator = new RoomCoordinator();
    private final InMemoryRoomRepository roomRepository = spy(new InMemoryRoomRepository());
    private final InMemoryGameSessionRepository sessions = spy(new InMemoryGameSessionRepository());
    private final RoomEventPublisher roomPublisher = mock(RoomEventPublisher.class);
    private final GameEventPublisher gamePublisher = mock(GameEventPublisher.class);
    private final GameEngine engine = spy(new GameEngine());
    private final DefaultRoomService rooms = new DefaultRoomService(new DefaultMapLayoutService(), roomRepository, roomPublisher, coordinator, mock(com.groupd.roborally.room.messaging.RoomAccessRevoker.class));
    private final DefaultPublicRoomService publicRooms = new DefaultPublicRoomService(rooms, coordinator, roomPublisher,
            new InMemoryFinishedPublicRoomRepository());
    private final GameApplicationService games = new GameApplicationService(rooms, gamePublisher, sessions, engine, coordinator,
            null, null, null, publicRooms);
    private final RoomLifecycleService lifecycle = new RoomLifecycleService(rooms, games, publicRooms, coordinator);

    private GameRoom createBattleRoom() {
        GameRoom room = rooms.createRoom("Host", "host", false, 2);
        rooms.joinRoom(room.roomCode(), "Guest", "guest");
        var spawns = rooms.createGameMap(room).getSpawnPositions();
        rooms.selectRobot(room.gameId(), "host", 1);
        rooms.selectRobot(room.gameId(), "guest", 2);
        rooms.selectStart(room.gameId(), "host", spawns.get(0), room.mapId());
        rooms.selectStart(room.gameId(), "guest", spawns.get(1), room.mapId());
        return rooms.getRoom(room.gameId(), "host");
    }

    @Test
    void readyCanBeFirstGameCommandButCannotBypassRoomMembership() {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        assertNull(sessions.find(room.gameId()));
        games.markPlayerReady(room.gameId().toString(), "guest", true);
        assertNotNull(sessions.find(room.gameId()));
        verify(gamePublisher).publishPlayerReady(room.gameId().toString(), "guest", true);
        lifecycle.kick(room.gameId(), "host", "guest", null);
        assertThrows(PlayerKickedException.class, () -> games.markPlayerReady(room.gameId().toString(), "guest", false));
        verify(gamePublisher, times(2)).publishGameState(any());
        verifyNoMoreInteractions(gamePublisher);
    }

    @Test
    void stoppedPublicMatchStaysFinishedAfterTheHostClosesIt() {
        GameRoom room = createBattleRoom();
        publicRooms.setVisibility(room.gameId(), "host", true);
        rooms.startRoom(room.gameId(), "host");
        games.getGameState(room.gameId(), "host");
        doThrow(new IllegalStateException("broker unavailable"))
                .when(roomPublisher).publishRobotNamesChanged(eq(room.gameId()), anyList());
        doThrow(new IllegalStateException("broker unavailable"))
                .when(roomPublisher).publishPlayerKicked(eq(room.gameId()), eq("guest"), isNull());

        assertDoesNotThrow(() -> lifecycle.kick(room.gameId(), "host", "guest", null));
        assertFalse(sessions.find(room.gameId()).getRobots().containsKey("guest"));
        assertTrue(games.getGameState(room.gameId(), "host").stopped());
        assertEquals(PublicRoomStatus.FINISHED, publicRooms.listPublicRooms("host").getFirst().status());
        verify(roomPublisher).publishPlayerKicked(room.gameId(), "guest", null);
        lifecycle.leave(room.gameId(), "host");
        assertNull(sessions.find(room.gameId()));
        assertEquals(1, publicRooms.listPublicRooms("host").size());
        assertEquals(PublicRoomStatus.FINISHED, publicRooms.listPublicRooms("host").getFirst().status());
    }

    @Test
    void lifecycleNotificationsObserveCompletedSessionCleanupWithoutHoldingRoomLock() {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        games.getGameState(room.gameId(), "host");
        try (var executor = Executors.newSingleThreadExecutor()) {
            doAnswer(invocation -> {
                try {
                    var state = executor.submit(() -> games.getGameState(room.gameId(), "host")).get(5, TimeUnit.SECONDS);
                    assertTrue(state.stopped());
                    assertEquals(1, state.robots().size());
                } catch (Exception exception) {
                    fail(exception);
                }
                return null;
            }).when(roomPublisher).publishRobotNamesChanged(eq(room.gameId()), anyList());
            lifecycle.leave(room.gameId(), "guest");
        }
    }

    @Test
    void hostLeaveWaitsForSessionCreationThenRemovesItWithoutResurrection() throws Exception {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        CountDownLatch creating = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        doAnswer(invocation -> {
            creating.countDown();
            await(release);
            return invocation.callRealMethod();
        }).when(sessions).getOrCreate(eq(room.gameId()), any());
        try (var executor = Executors.newFixedThreadPool(2)) {
            var read = executor.submit(() -> games.getGameState(room.gameId(), "host"));
            try {
                await(creating);
                CountDownLatch leaving = new CountDownLatch(1);
                var leave = executor.submit(() -> { leaving.countDown(); lifecycle.leave(room.gameId(), "host"); });
                await(leaving);
                assertThrows(TimeoutException.class, () -> leave.get(100, TimeUnit.MILLISECONDS));
                release.countDown();
                read.get(5, TimeUnit.SECONDS);
                leave.get(5, TimeUnit.SECONDS);
                assertNull(sessions.find(room.gameId()));
                assertThrows(ResponseStatusException.class, () -> games.getGameState(room.gameId(), "host"));
                assertNull(sessions.find(room.gameId()));
            } finally {
                release.countDown();
            }
        }
    }

    @Test
    void guestLeaveWaitsForStartAndStopsTheNewGame() throws Exception {
        GameRoom room = createBattleRoom();
        CountDownLatch starting = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        doAnswer(invocation -> {
            GameRoom saved = invocation.getArgument(0);
            if (saved.status() == RoomStatus.STARTED && saved.players().size() == 2) {
                starting.countDown();
                await(release);
            }
            return invocation.callRealMethod();
        }).when(roomRepository).save(any());
        try (var executor = Executors.newFixedThreadPool(2)) {
            var start = executor.submit(() -> rooms.startRoom(room.gameId(), "host"));
            try {
                await(starting);
                CountDownLatch leaving = new CountDownLatch(1);
                var leave = executor.submit(() -> { leaving.countDown(); lifecycle.leave(room.gameId(), "guest"); });
                await(leaving);
                assertThrows(TimeoutException.class, () -> leave.get(100, TimeUnit.MILLISECONDS));
                release.countDown();
                start.get(5, TimeUnit.SECONDS);
                leave.get(5, TimeUnit.SECONDS);
                assertTrue(games.getGameState(room.gameId(), "host").stopped());
            } finally {
                release.countDown();
            }
        }
    }

    @Test
    void kickWaitsForSubmissionThenRejectsFurtherCommandsFromRemovedPlayer() throws Exception {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        var program = new ProgramSubmission(games.getPlayerHand(room.gameId(), "guest").cards().stream()
                .filter(card -> card != CardType.WEASEL_ROUTINE && card != CardType.SANDBOX_ROUTINE
                        && card != CardType.AGAIN).limit(5).toList());
        CountDownLatch submitting = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        doAnswer(invocation -> {
            submitting.countDown();
            await(release);
            return invocation.callRealMethod();
        }).when(engine).submitRegisters(any(GameSession.class), eq("guest"), anyList());
        try (var executor = Executors.newFixedThreadPool(2)) {
            var submit = executor.submit(() -> games.submitPlayerRegisters(room.gameId(), "guest", program));
            try {
                await(submitting);
                CountDownLatch kicking = new CountDownLatch(1);
                var kick = executor.submit(() -> { kicking.countDown(); return lifecycle.kick(room.gameId(), "host", "guest", null); });
                await(kicking);
                assertThrows(TimeoutException.class, () -> kick.get(100, TimeUnit.MILLISECONDS));
                release.countDown();
                submit.get(5, TimeUnit.SECONDS);
                kick.get(5, TimeUnit.SECONDS);
                assertFalse(sessions.find(room.gameId()).getRobots().containsKey("guest"));
                assertThrows(PlayerKickedException.class, () -> games.submitPlayerRegisters(room.gameId(), "guest", program));
                assertThrows(PlayerKickedException.class, () -> games.getPlayerHand(room.gameId(), "guest"));
            } finally {
                release.countDown();
            }
        }
    }
    @Test
    void simultaneousProgramsResolveExactlyOneRound() throws Exception {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        var hostProgram = createProgram(room, "host");
        var guestProgram = createProgram(room, "guest");
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch release = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var host = executor.submit(() -> {
                ready.countDown();
                await(release);
                games.submitPlayerRegisters(room.gameId(), "host", hostProgram);
            });
            var guest = executor.submit(() -> {
                ready.countDown();
                await(release);
                games.submitPlayerRegisters(room.gameId(), "guest", guestProgram);
            });
            try {
                await(ready);
            } finally {
                release.countDown();
            }
            host.get(5, TimeUnit.SECONDS);
            guest.get(5, TimeUnit.SECONDS);
        }
        var state = games.getGameState(room.gameId(), "host");
        assertEquals(2, state.round());
        assertEquals(1, state.lastResolution().round());
        assertTrue(state.lockedInPlayerIds().isEmpty());
    }

    private ProgramSubmission createProgram(GameRoom room, String playerId) {
        games.getPlayerHand(room.gameId(), playerId); // deals the hand
        // Only turn cards: they cannot move a robot off the board (it would reboot and stop the round) or need a choice.
        return SafeHands.replaceHand(sessions.find(room.gameId()).getPlayerMat(playerId));
    }

    @Test
    void recoverySnapshotContainsOnlyCallersHandAndMatchesLiveRevision() {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        var initial = games.getRecoverySnapshot(room.gameId(), "host");
        assertEquals("host", initial.hand().playerId());
        assertEquals(9, initial.hand().cards().size());
        assertEquals(initial, games.getRecoverySnapshot(room.gameId(), "host"));
        games.markPlayerReady(room.gameId().toString(), "guest", true, initial.state().round());
        var recovered = games.getRecoverySnapshot(room.gameId(), "host");
        assertEquals(initial.hand(), recovered.hand());
        assertEquals(initial.state().revision() + 1, recovered.state().revision());
        assertEquals(java.util.Map.of("guest", true), recovered.state().readyPlayers());
        var published = org.mockito.ArgumentCaptor.forClass(com.groupd.roborally.game.dto.response.GameStateResultResponse.class);
        verify(gamePublisher, times(2)).publishGameState(published.capture());
        assertEquals(recovered.state(), published.getValue());
        assertTrue(initial.state().readyPlayers().isEmpty(), "Captured snapshots must not change later");
        assertThrows(ResponseStatusException.class, () -> games.getRecoverySnapshot(room.gameId(), "outsider"));
    }

    @Test
    void staleRoundCommandsDoNotMutateOrPublish() {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        var initial = games.getRecoverySnapshot(room.gameId(), "host");
        clearInvocations(gamePublisher);
        int staleRound = initial.state().round() - 1;
        assertThrows(IllegalStateException.class, () -> games.markPlayerReady(room.gameId().toString(), "host", true, staleRound));
        assertThrows(IllegalStateException.class, () -> games.submitPlayerRegisters(room.gameId(), "host",
                new ProgramSubmission(initial.hand().cards().subList(0, 5), staleRound)));
        assertThrows(IllegalStateException.class, () -> games.chooseAction(room.gameId(), "host", CardType.MOVE_1, staleRound));
        assertEquals(initial, games.getRecoverySnapshot(room.gameId(), "host"));
        verifyNoInteractions(gamePublisher);
    }

    @Test
    void delayedPublicationRetainsItsOriginalRevisionAndCanBeReconciledWithSnapshot() throws Exception {
        GameRoom room = createBattleRoom();
        rooms.startRoom(room.gameId(), "host");
        long initialRevision = games.getGameState(room.gameId(), "host").revision();
        CountDownLatch firstPublishing = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        var received = new java.util.concurrent.CopyOnWriteArrayList<com.groupd.roborally.game.dto.response.GameStateResultResponse>();
        doAnswer(invocation -> {
            com.groupd.roborally.game.dto.response.GameStateResultResponse snapshot = invocation.getArgument(0);
            if (snapshot.revision() == initialRevision + 1) {
                firstPublishing.countDown();
                await(release);
            }
            received.add(snapshot);
            return null;
        }).when(gamePublisher).publishGameState(any());
        try (var executor = Executors.newSingleThreadExecutor()) {
            var first = executor.submit(() -> games.markPlayerReady(room.gameId().toString(), "host", true));
            try {
                await(firstPublishing);
                games.markPlayerReady(room.gameId().toString(), "host", false);
                var latest = games.getGameState(room.gameId(), "host");
                assertEquals(initialRevision + 2, latest.revision());
                release.countDown();
                first.get(5, TimeUnit.SECONDS);
                assertEquals(java.util.List.of(initialRevision + 2, initialRevision + 1), received.stream().map(snapshot -> snapshot.revision()).toList());
                assertEquals(latest, received.stream().max(java.util.Comparator.comparingLong(snapshot -> snapshot.revision())).orElseThrow());
                assertFalse(latest.readyPlayers().get("host"));
            } finally {
                release.countDown();
            }
        }
    }

}
