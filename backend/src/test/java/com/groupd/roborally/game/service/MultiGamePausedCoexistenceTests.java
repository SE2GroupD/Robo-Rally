package com.groupd.roborally.game.service;

import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PauseVoteStatus;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;
import com.groupd.roborally.game.service.engine.GameEngine;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.model.ActiveRoom;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import com.groupd.roborally.room.service.DefaultPublicRoomService;
import com.groupd.roborally.room.service.DefaultRoomService;
import com.groupd.roborally.room.service.RoomCoordinator;
import com.groupd.roborally.room.service.RoomLifecycleService;
import com.groupd.roborally.security.JwtMockFactory;
import com.groupd.roborally.security.messaging.StompRoomAccessRegistry;
import com.groupd.roborally.support.InMemoryFinishedPublicRoomRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Verifies that a player in a paused ongoing match can host, join, or play another match
 * without affecting the paused match, and still rejoin the paused match on time with others.
 */
class MultiGamePausedCoexistenceTests {

    private RoomCoordinator coordinator;
    private InMemoryRoomRepository roomRepository;
    private StompRoomAccessRegistry accessRegistry;
    private DefaultRoomService roomService;
    private DefaultPublicRoomService publicRoomService;
    private InMemoryGameSessionRepository sessionRepository;
    private DefaultPlayerPresenceService presenceService;
    private GameApplicationService gameService;
    private RoomLifecycleService lifecycleService;

    @BeforeEach
    void setUp() {
        coordinator = new RoomCoordinator();
        roomRepository = new InMemoryRoomRepository();
        accessRegistry = new StompRoomAccessRegistry(roomRepository, coordinator);
        roomService = new DefaultRoomService(
                new DefaultMapLayoutService(),
                roomRepository,
                mock(RoomEventPublisher.class),
                coordinator,
                accessRegistry);
        publicRoomService = new DefaultPublicRoomService(
                roomService, coordinator, null, new InMemoryFinishedPublicRoomRepository());
        sessionRepository = new InMemoryGameSessionRepository();

        @SuppressWarnings("unchecked")
        ObjectProvider<GameService> gameServiceProvider = mock(ObjectProvider.class);
        presenceService = new DefaultPlayerPresenceService(
                sessionRepository, mock(GameEventPublisher.class), coordinator, gameServiceProvider);
        gameService = new GameApplicationService(
                roomService,
                mock(GameEventPublisher.class),
                sessionRepository,
                new GameEngine(),
                coordinator,
                null,
                null,
                presenceService,
                publicRoomService);
        when(gameServiceProvider.getIfAvailable()).thenReturn(gameService);

        lifecycleService = new RoomLifecycleService(roomService, gameService, publicRoomService, coordinator);
    }

    private GameRoom startBattle(String hostId, String hostName, String guestId, String guestName) {
        GameRoom room = roomService.createRoom(hostName, hostId, false, 2);
        roomService.joinRoom(room.roomCode(), guestName, guestId);
        roomService.selectRobot(room.gameId(), hostId, 1);
        roomService.selectRobot(room.gameId(), guestId, 2);
        List<Position> spawns = roomService.createGameMap(room).getSpawnPositions();
        roomService.selectStart(room.gameId(), hostId, spawns.get(0), room.mapId());
        roomService.selectStart(room.gameId(), guestId, spawns.get(1), room.mapId());
        return roomService.startRoom(room.gameId(), hostId);
    }

    @Test
    void playerInPausedBattleCanHostAndLeaveAnotherBattleAndStillRejoinPausedBattleOnTime() {
        // 1. Alice (host) and Bob (guest) start Battle A and vote to pause it for 5 minutes.
        GameRoom battleA = startBattle("alice", "Alice", "bob", "Bob");
        Instant resumeA = Instant.now().plus(Duration.ofMinutes(5));
        gameService.getRecoverySnapshot(battleA.gameId(), "alice");
        gameService.getRecoverySnapshot(battleA.gameId(), "bob");
        gameService.requestPause(battleA.gameId(), "alice", resumeA);
        gameService.castPauseVote(battleA.gameId(), "bob", true);
        assertTrue(sessionRepository.find(battleA.gameId()).isPaused());

        // 2. While Battle A is paused, Alice hosts Battle B with Carol and Bob joins Battle C with Dave.
        GameRoom battleB = startBattle("alice", "Alice", "carol", "Carol");
        gameService.getRecoverySnapshot(battleB.gameId(), "alice");
        gameService.getRecoverySnapshot(battleB.gameId(), "carol");

        GameRoom battleC = startBattle("dave", "Dave", "bob", "Bob");
        gameService.getRecoverySnapshot(battleC.gameId(), "dave");
        gameService.getRecoverySnapshot(battleC.gameId(), "bob");

        // 3. Active room lists for both Alice and Bob contain paused Battle A first, plus their second game.
        List<ActiveRoom> aliceActive = lifecycleService.listActiveRooms("alice");
        assertEquals(List.of(battleA.gameId(), battleB.gameId()),
                aliceActive.stream().map(entry -> entry.room().gameId()).toList());
        assertTrue(aliceActive.get(0).paused());
        assertEquals(resumeA, aliceActive.get(0).pauseEndsAt());
        assertFalse(aliceActive.get(1).paused());

        List<ActiveRoom> bobActive = lifecycleService.listActiveRooms("bob");
        assertEquals(List.of(battleA.gameId(), battleC.gameId()),
                bobActive.stream().map(entry -> entry.room().gameId()).toList());
        assertTrue(bobActive.get(0).paused());

        // 4. STOMP authorization works for both rooms, and leaving Battle B only revokes Battle B.
        accessRegistry.connect("ws-alice", JwtMockFactory.createJwt("alice"));
        accessRegistry.subscribe("ws-alice", "sub-a", "/topic/game/" + battleA.gameId() + "/state-update");
        accessRegistry.subscribe("ws-alice", "sub-b", "/topic/game/" + battleB.gameId() + "/state-update");
        accessRegistry.authorizeSend("ws-alice", "/app/game/" + battleA.gameId() + "/heartbeat");
        accessRegistry.authorizeSend("ws-alice", "/app/game/" + battleB.gameId() + "/heartbeat");

        // Alice ends Battle B, Bob leaves Battle C.
        lifecycleService.leave(battleB.gameId(), "alice");
        lifecycleService.leave(battleC.gameId(), "bob");

        assertNull(roomRepository.findById(battleB.gameId()));
        assertNotNull(roomRepository.findById(battleA.gameId()));
        assertTrue(sessionRepository.find(battleA.gameId()).isPaused());
        // Alice can still send heartbeats and rejoin Battle A.
        assertDoesNotThrow(() -> accessRegistry.authorizeSend("ws-alice", "/app/game/" + battleA.gameId() + "/heartbeat"));

        // 5. Alice and Bob rejoin Battle A on time; Battle A resumes with both players intact.
        gameService.getRecoverySnapshot(battleA.gameId(), "alice");
        gameService.getRecoverySnapshot(battleA.gameId(), "bob");
        gameService.tickPauseTimers(battleA.gameId(), resumeA);

        GameSession sessionA = sessionRepository.find(battleA.gameId());
        assertNotNull(sessionA);
        assertFalse(sessionA.isPaused());
        assertEquals(PauseVoteStatus.RESUMED, sessionA.getPauseState().getStatus());
        assertEquals(2, sessionA.getRobots().size());
    }

    @Test
    void multiplePausedGamesStayIsolatedByPresenceAndDeadline() {
        GameRoom battleA = startBattle("alice", "Alice", "bob", "Bob");
        GameRoom battleB = startBattle("alice", "Alice", "carol", "Carol");

        Instant resumeSoon = Instant.now().plus(Duration.ofMinutes(2));
        Instant resumeLater = Instant.now().plus(Duration.ofMinutes(10));

        gameService.getRecoverySnapshot(battleA.gameId(), "alice");
        gameService.getRecoverySnapshot(battleA.gameId(), "bob");
        gameService.requestPause(battleA.gameId(), "alice", resumeLater);
        gameService.castPauseVote(battleA.gameId(), "bob", true);

        gameService.getRecoverySnapshot(battleB.gameId(), "alice");
        gameService.getRecoverySnapshot(battleB.gameId(), "carol");
        gameService.requestPause(battleB.gameId(), "alice", resumeSoon);
        gameService.castPauseVote(battleB.gameId(), "carol", true);

        // Listing active rooms sorts Battle B (resuming sooner) before Battle A (resuming later)
        // and must NOT record presence activity.
        List<ActiveRoom> active = lifecycleService.listActiveRooms("alice");
        assertEquals(List.of(battleB.gameId(), battleA.gameId()),
                active.stream().map(entry -> entry.room().gameId()).toList());

        // Battle B resumes at its scheduled time while Battle A remains paused.
        gameService.tickPauseTimers(battleB.gameId(), resumeSoon);
        assertFalse(sessionRepository.find(battleB.gameId()).isPaused());
        assertTrue(sessionRepository.find(battleA.gameId()).isPaused());

        // After Battle B resumes, Battle A (still paused) moves to the top of Alice's active list.
        List<ActiveRoom> activeAfterResume = lifecycleService.listActiveRooms("alice");
        assertEquals(List.of(battleA.gameId(), battleB.gameId()),
                activeAfterResume.stream().map(entry -> entry.room().gameId()).toList());
        assertTrue(activeAfterResume.get(0).paused());
        assertFalse(activeAfterResume.get(1).paused());
    }

    @Test
    void readingActiveGameStatusDoesNotRecordPresenceOrCreateSession() {
        GameRoom battleA = startBattle("alice", "Alice", "bob", "Bob");

        // Before anyone opens /game, getActiveGameStatus returns NOT_STARTED without creating a session.
        assertEquals(ActiveGameStatus.NOT_STARTED, gameService.getActiveGameStatus(battleA.gameId()));
        assertNull(sessionRepository.find(battleA.gameId()));

        // Start a training run while Battle A is paused and verify leaving training keeps Battle A paused.
        GameRoom training = roomService.createRoom("Alice", "alice", true);
        roomService.startRoom(training.gameId(), "alice");
        gameService.getRecoverySnapshot(training.gameId(), "alice");

        assertEquals(2, lifecycleService.listActiveRooms("alice").size());

        lifecycleService.leave(training.gameId(), "alice");
        List<ActiveRoom> remaining = lifecycleService.listActiveRooms("alice");
        assertEquals(1, remaining.size());
        assertEquals(battleA.gameId(), remaining.getFirst().room().gameId());
    }

    @Test
    void queryingActiveGameStatusDoesNotRecordPresenceInPausedGame() {
        PlayerPresenceService spyPresence = mock(PlayerPresenceService.class);
        when(spyPresence.getDisconnectedPlayers(org.mockito.ArgumentMatchers.any())).thenReturn(List.of());
        GameApplicationService isolatedGameService = new GameApplicationService(
                roomService,
                mock(GameEventPublisher.class),
                sessionRepository,
                new GameEngine(),
                coordinator,
                null,
                null,
                spyPresence,
                publicRoomService);
        RoomLifecycleService isolatedLifecycle =
                new RoomLifecycleService(roomService, isolatedGameService, publicRoomService, coordinator);

        GameRoom battleA = startBattle("alice", "Alice", "bob", "Bob");
        Instant resumeA = Instant.now().plus(Duration.ofMinutes(5));
        isolatedGameService.getRecoverySnapshot(battleA.gameId(), "alice");
        isolatedGameService.getRecoverySnapshot(battleA.gameId(), "bob");
        isolatedGameService.requestPause(battleA.gameId(), "alice", resumeA);
        isolatedGameService.castPauseVote(battleA.gameId(), "bob", true);

        org.mockito.Mockito.clearInvocations(spyPresence);

        // Listing active games for Alice (e.g. while on Main Menu or playing Battle B) must NOT mark her present in Battle A.
        List<ActiveRoom> active = isolatedLifecycle.listActiveRooms("alice");
        assertEquals(1, active.size());
        assertTrue(active.getFirst().paused());
        assertEquals(resumeA, active.getFirst().pauseEndsAt());
        org.mockito.Mockito.verify(spyPresence, org.mockito.Mockito.never())
                .recordActivity(battleA.gameId(), "alice");
    }
}
