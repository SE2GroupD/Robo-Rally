package com.groupd.roborally.game.service;

import tools.jackson.databind.ObjectMapper;
import com.groupd.roborally.game.dto.response.GameSnapshotResponse;
import com.groupd.roborally.game.entity.GameSnapshotEntity;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.repository.GameSnapshotRepository;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;
import com.groupd.roborally.game.service.engine.GameEngine;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import com.groupd.roborally.room.service.RoomCoordinator;
import com.groupd.roborally.room.service.RoomService;
import com.groupd.roborally.support.SafeHands;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GameSnapshotAndPresenceTests {

    private final UUID gameId = UUID.randomUUID();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<UUID, GameSnapshotEntity> storedSnapshots = new ConcurrentHashMap<>();
    private final GameSnapshotRepository snapshotRepository = new GameSnapshotRepository() {
        @Override
        public Optional<GameSnapshotEntity> findByGameId(UUID id) {
            return Optional.ofNullable(storedSnapshots.get(id));
        }

        @Override
        public void save(GameSnapshotEntity entity) {
            storedSnapshots.put(entity.getGameId(), entity);
        }

        @Override
        public void deleteByGameId(UUID id) {
            storedSnapshots.remove(id);
        }

        @Override
        public List<GameSnapshotEntity> findAll() {
            return List.copyOf(storedSnapshots.values());
        }
    };

    private final RoomService roomService = mock(RoomService.class);
    private final GameEventPublisher eventPublisher = mock(GameEventPublisher.class);
    private final RoomCoordinator coordinator = new RoomCoordinator();
    private DefaultGameSnapshotService snapshotService;
    private GameRoom room;
    private GameMap board;

    @BeforeEach
    void setUp() {
        storedSnapshots.clear();
        snapshotService = new DefaultGameSnapshotService(snapshotRepository, objectMapper);
        board = new GameMap(
                5,
                5,
                List.of(Tile.createCheckpoint(4, 4, 1), Tile.createCheckpoint(4, 3, 2)),
                List.of(new Position(0, 0), new Position(0, 1)));
        room = new GameRoom(
                gameId,
                "ABCDEF",
                "p1",
                List.of(
                        new RoomPlayer("p1", "Alice", 1, new Position(0, 0), "BotA"),
                        new RoomPlayer("p2", "Bob", 2, new Position(0, 1), "BotB")),
                RoomStatus.STARTED,
                false,
                "starter",
                2);
        when(roomService.getRoom(eq(gameId), anyString())).thenReturn(room);
        when(roomService.getRoomByGameId(gameId)).thenReturn(room);
        when(roomService.createGameMap(room)).thenReturn(board);
    }

    @Test
    void crashDuringRoundRestoresStartOfRoundWithSameHandAndDiscardsSubmissions() {
        InMemoryGameSessionRepository sessionsBeforeCrash = new InMemoryGameSessionRepository();
        GameApplicationService beforeCrash = new GameApplicationService(
                roomService, eventPublisher, sessionsBeforeCrash, new GameEngine(), coordinator, null, snapshotService);

        var p1HandBefore = beforeCrash.getPlayerHand(gameId, "p1").cards();
        var p2HandBefore = beforeCrash.getPlayerHand(gameId, "p2").cards();

        // P1 locks in registers before the server crashes mid-programming.
        beforeCrash.submitPlayerRegisters(gameId, "p1", new ProgramSubmission(
                p1HandBefore.stream().filter(card -> card != CardType.AGAIN).limit(5).toList(), 1));
        assertTrue(beforeCrash.getGameState(gameId, "p1").lockedInPlayerIds().contains("p1"));

        // Simulate server restart: new in-memory session repository loads from persistent snapshot.
        InMemoryGameSessionRepository sessionsAfterRestart = new InMemoryGameSessionRepository();
        GameApplicationService afterRestart = new GameApplicationService(
                roomService, eventPublisher, sessionsAfterRestart, new GameEngine(), coordinator, null, snapshotService);

        var restoredState = afterRestart.getGameState(gameId, "p1");
        assertEquals(1, restoredState.round());
        assertTrue(restoredState.lockedInPlayerIds().isEmpty(), "Submissions made after round start must be discarded");

        assertEquals(p1HandBefore, afterRestart.getPlayerHand(gameId, "p1").cards());
        assertEquals(p2HandBefore, afterRestart.getPlayerHand(gameId, "p2").cards());
    }

    @Test
    void roundTransitionSavesSnapshotAndEndGameDeletesSnapshot() {
        InMemoryGameSessionRepository sessions = new InMemoryGameSessionRepository();
        GameApplicationService service = new GameApplicationService(
                roomService, eventPublisher, sessions, new GameEngine(), coordinator, null, snapshotService);

        service.getPlayerHand(gameId, "p1");
        service.getPlayerHand(gameId, "p2");
        GameSession liveSession = sessions.find(gameId);

        ProgramSubmission safeP1 = SafeHands.replaceHand(liveSession.getPlayerMat("p1"));
        ProgramSubmission safeP2 = SafeHands.replaceHand(liveSession.getPlayerMat("p2"));

        service.submitPlayerRegisters(gameId, "p1", safeP1);
        service.submitPlayerRegisters(gameId, "p2", safeP2);
        assertEquals(2, service.getGameState(gameId, "p1").round());

        // Deal round 2 hands and verify restart restores round 2 with identical hands and robot orientations.
        service.finishActivation(gameId, "p1", 2);
        var round2HandP1 = service.getPlayerHand(gameId, "p1").cards();
        var stateBeforeRestart = service.getGameState(gameId, "p1");

        InMemoryGameSessionRepository restartedSessions = new InMemoryGameSessionRepository();
        GameApplicationService afterRestart = new GameApplicationService(
                roomService, eventPublisher, restartedSessions, new GameEngine(), coordinator, null, snapshotService);

        var restoredState = afterRestart.getGameState(gameId, "p1");
        assertEquals(2, restoredState.round());
        assertEquals(stateBeforeRestart.robots(), restoredState.robots());
        assertEquals(round2HandP1, afterRestart.getPlayerHand(gameId, "p1").cards());

        afterRestart.endGame(gameId);
        assertFalse(storedSnapshots.containsKey(gameId), "Ending a game must delete its persistent snapshot");
    }

    @Test
    void olderOrUnknownSnapshotVersionIsRejectedWithError() {
        GameSnapshotResponse invalid = new GameSnapshotResponse();
        invalid.version = GameSnapshotResponse.CURRENT_VERSION - 1;
        invalid.gameId = gameId.toString();

        GameSnapshotEntity entity = new GameSnapshotEntity();
        entity.setGameId(gameId);
        entity.setVersion(invalid.version);
        entity.setSnapshotJson(objectMapper.writeValueAsString(invalid));
        entity.setSavedAt(Instant.now());
        snapshotRepository.save(entity);

        var ex = assertThrows(IllegalStateException.class, () -> snapshotService.loadSnapshot(gameId));
        assertTrue(ex.getMessage().contains("Unsupported snapshot version"));

        InMemoryRoomRepository roomRepository = new InMemoryRoomRepository();
        RoomRecoveryInitializer initializer = new RoomRecoveryInitializer(snapshotRepository, roomRepository, objectMapper);
        initializer.restoreRoomsFromSnapshots();
        assertNull(roomRepository.findById(gameId), "Rejected snapshot version must not be loaded into rooms");
    }

    @Test
    void snapshotServiceHandlesCorruptJsonAndRepositoryErrorsGracefully() {
        GameSnapshotEntity corrupt = new GameSnapshotEntity();
        corrupt.setGameId(gameId);
        corrupt.setVersion(GameSnapshotResponse.CURRENT_VERSION);
        corrupt.setSnapshotJson("{not-valid-json");
        snapshotRepository.save(corrupt);

        assertTrue(snapshotService.loadSnapshot(gameId).isEmpty());

        GameSnapshotRepository failingRepo = mock(GameSnapshotRepository.class);
        when(failingRepo.findByGameId(any())).thenThrow(new RuntimeException("DB down"));
        doThrow(new RuntimeException("DB down")).when(failingRepo).save(any());
        doThrow(new RuntimeException("DB down")).when(failingRepo).deleteByGameId(any());

        DefaultGameSnapshotService resilientService = new DefaultGameSnapshotService(failingRepo, objectMapper);
        assertTrue(resilientService.loadSnapshot(gameId).isEmpty());
        assertDoesNotThrow(() -> resilientService.saveSnapshot(room, new GameSession(board)));
        assertDoesNotThrow(() -> resilientService.deleteSnapshot(gameId));
    }

    @Test
    void roomRecoveryInitializerRestoresValidSnapshotRoomAndHandlesFallbacksAndErrors() {
        GameSession session = new GameSession(board);
        session.addPlayer("p1", new Position(0, 0), Direction.EAST);
        session.addPlayer("p2", new Position(0, 1), Direction.EAST);
        snapshotService.saveSnapshot(room, session);

        // Also store a minimal snapshot with null optional fields to test fallback defaults.
        UUID fallbackGameId = UUID.randomUUID();
        GameSnapshotResponse minimal = new GameSnapshotResponse();
        minimal.version = GameSnapshotResponse.CURRENT_VERSION;
        minimal.gameId = fallbackGameId.toString();
        minimal.round = 1;
        GameSnapshotResponse.RobotDto minimalRobot = new GameSnapshotResponse.RobotDto();
        minimalRobot.playerId = "solo";
        minimalRobot.direction = Direction.NORTH.name();
        minimal.robots = List.of(minimalRobot);
        minimal.checkpoints = Map.of("solo", 1);
        minimal.playerMats = Map.of();

        GameSnapshotEntity minimalEntity = new GameSnapshotEntity();
        minimalEntity.setGameId(fallbackGameId);
        minimalEntity.setVersion(GameSnapshotResponse.CURRENT_VERSION);
        minimalEntity.setSnapshotJson(objectMapper.writeValueAsString(minimal));
        snapshotRepository.save(minimalEntity);

        // Also store a corrupt snapshot entity to verify it does not abort recovery of other rooms.
        UUID corruptGameId = UUID.randomUUID();
        GameSnapshotEntity corruptEntity = new GameSnapshotEntity();
        corruptEntity.setGameId(corruptGameId);
        corruptEntity.setVersion(GameSnapshotResponse.CURRENT_VERSION);
        corruptEntity.setSnapshotJson("{corrupt");
        snapshotRepository.save(corruptEntity);

        InMemoryRoomRepository roomRepository = new InMemoryRoomRepository();
        RoomRecoveryInitializer initializer = new RoomRecoveryInitializer(snapshotRepository, roomRepository, objectMapper);
        initializer.restoreRoomsFromSnapshots();

        GameRoom restored = roomRepository.findById(gameId);
        assertNotNull(restored);
        assertEquals("ABCDEF", restored.roomCode());
        assertEquals(RoomStatus.STARTED, restored.status());
        assertEquals(2, restored.players().size());

        GameRoom restoredMinimal = roomRepository.findById(fallbackGameId);
        assertNotNull(restoredMinimal);
        assertEquals("solo", restoredMinimal.hostPlayerId());
        assertEquals(2, restoredMinimal.maxPlayers());
        assertEquals("solo", restoredMinimal.players().getFirst().playerName());
        assertEquals(1, restoredMinimal.players().getFirst().avatarId());
        assertEquals("Robot", restoredMinimal.players().getFirst().robotName());

        // Calling restoreRoomsFromSnapshots again skips already-restored rooms.
        initializer.restoreRoomsFromSnapshots();
        assertNotNull(roomRepository.findById(gameId));

        // Repository throwing on findAll is ignored gracefully.
        GameSnapshotRepository failingRepo = mock(GameSnapshotRepository.class);
        when(failingRepo.findAll()).thenThrow(new RuntimeException("Table missing"));
        RoomRecoveryInitializer failingInitializer = new RoomRecoveryInitializer(failingRepo, roomRepository, objectMapper);
        assertDoesNotThrow(failingInitializer::restoreRoomsFromSnapshots);
    }

    @Test
    void presenceServiceMarksPlayerDisconnectedAfter20SecondsAndClearsOnReconnect() {
        InMemoryGameSessionRepository sessions = new InMemoryGameSessionRepository();
        @SuppressWarnings("unchecked")
        ObjectProvider<GameService> provider = mock(ObjectProvider.class);
        DefaultPlayerPresenceService presence = new DefaultPlayerPresenceService(
                sessions, eventPublisher, coordinator, provider);
        GameApplicationService service = new GameApplicationService(
                roomService, eventPublisher, sessions, new GameEngine(), coordinator, null, snapshotService, presence);
        when(provider.getIfAvailable()).thenReturn(service);

        presence.recordActivity(null, "p1");
        presence.recordActivity(gameId, null);

        service.getPlayerHand(gameId, "p1");
        service.getPlayerHand(gameId, "p2");
        assertTrue(presence.getDisconnectedPlayers(gameId).isEmpty());

        // Backdate p2's lastSeen timestamp by 25 seconds to simulate silence > 20s.
        @SuppressWarnings("unchecked")
        var lastSeenByGame = (ConcurrentHashMap<UUID, ConcurrentHashMap<String, Instant>>)
                ReflectionTestUtils.getField(presence, "lastSeenByGame");
        assertNotNull(lastSeenByGame);
        lastSeenByGame.get(gameId).put("p2", Instant.now().minusSeconds(25));

        presence.sweepDisconnectedPlayers();

        assertEquals(List.of("p2"), presence.getDisconnectedPlayers(gameId));
        assertTrue(service.getGameState(gameId, "p1").disconnectedPlayerIds().contains("p2"));
        assertFalse(service.getGameState(gameId, "p1").lockedInPlayerIds().contains("p2"),
                "Disconnecting must not submit a program before the shared timer starts");

        // When p2 contacts the server again, the disconnected mark disappears.
        presence.recordActivity(gameId, "p2");
        assertTrue(presence.getDisconnectedPlayers(gameId).isEmpty());
        assertFalse(service.getGameState(gameId, "p1").disconnectedPlayerIds().contains("p2"));

        // When session is removed, sweep cleans up presence tracking for that game.
        sessions.remove(gameId);
        presence.sweepDisconnectedPlayers();
        assertTrue(presence.getDisconnectedPlayers(gameId).isEmpty());
    }

    @Test
    void disconnectedPlayerTimeoutPicksDefaultForInteractiveCardChoiceAndRebootDirection() {
        InMemoryGameSessionRepository sessions = new InMemoryGameSessionRepository();
        GameApplicationService service = new GameApplicationService(
                roomService, eventPublisher, sessions, new GameEngine(), coordinator, null, snapshotService);

        // 1. Interactive card choice (WEASEL_ROUTINE):
        GameSession cardChoiceSession = new GameSession(board);
        cardChoiceSession.addPlayer(
                "p1",
                new Position(2, 2),
                Direction.EAST,
                new PlayerMat(List.of(
                        Card.of(CardType.WEASEL_ROUTINE),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT))));
        cardChoiceSession.addPlayer(
                "p2",
                new Position(2, 3),
                Direction.EAST,
                new PlayerMat(List.of(
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT))));
        sessions.save(gameId, cardChoiceSession);

        service.getPlayerHand(gameId, "p1");
        service.getPlayerHand(gameId, "p2");
        service.submitPlayerRegisters(gameId, "p1", new ProgramSubmission(
                List.of(CardType.WEASEL_ROUTINE, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT), 1));
        service.submitPlayerRegisters(gameId, "p2", new ProgramSubmission(
                List.of(CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT), 1));

        assertFalse(service.getGameState(gameId, "p1").pendingChoices().isEmpty());
        service.handleDisconnectedPlayerTimeout(gameId, "p1");
        assertFalse(service.getGameState(gameId, "p1").pendingChoices().isEmpty(),
                "Disconnect must not bypass the interactive choice deadline");
        service.chooseAction(gameId, "p1", CardType.TURN_LEFT, 1);
        assertEquals(2, service.getGameState(gameId, "p1").round());

        // 2. Reboot direction choice (robot moves off the board at (0,0) facing WEST):
        UUID rebootGameId = UUID.randomUUID();
        when(roomService.getRoom(eq(rebootGameId), anyString())).thenReturn(room);
        when(roomService.getRoomByGameId(rebootGameId)).thenReturn(room);

        GameSession rebootSession = new GameSession(board);
        rebootSession.addPlayer(
                "p1",
                new Position(0, 0),
                Direction.WEST,
                new PlayerMat(List.of(
                        Card.of(CardType.MOVE_1),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT))));
        rebootSession.addPlayer(
                "p2",
                new Position(2, 2),
                Direction.EAST,
                new PlayerMat(List.of(
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT),
                        Card.of(CardType.TURN_LEFT))));
        sessions.save(rebootGameId, rebootSession);

        service.getPlayerHand(rebootGameId, "p1");
        service.getPlayerHand(rebootGameId, "p2");
        service.submitPlayerRegisters(rebootGameId, "p1", new ProgramSubmission(
                List.of(CardType.MOVE_1, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT), 1));
        service.submitPlayerRegisters(rebootGameId, "p2", new ProgramSubmission(
                List.of(CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT), 1));

        assertFalse(service.getGameState(rebootGameId, "p1").pendingChoices().isEmpty());
        service.handleDisconnectedPlayerTimeout(rebootGameId, "p1");
        assertTrue(service.getGameState(rebootGameId, "p1").pendingChoices().isEmpty(),
                "Default reboot direction (NORTH) must resolve the pending reboot choice");
        assertEquals(2, service.getGameState(rebootGameId, "p1").round());
    }

    @Test
    void presenceSweepTicksPauseTimersAndSkipsAutoPlayWhenAllPlayersDisconnected() {
        InMemoryGameSessionRepository sessions = new InMemoryGameSessionRepository();
        @SuppressWarnings("unchecked")
        ObjectProvider<GameService> provider = mock(ObjectProvider.class);
        GameService mockGameService = mock(GameService.class);
        when(provider.getIfAvailable()).thenReturn(mockGameService);

        DefaultPlayerPresenceService presence = new DefaultPlayerPresenceService(
                sessions, eventPublisher, coordinator, provider);
        GameSession session = new GameSession(board);
        session.addPlayer("p1", new Position(0, 0), Direction.EAST);
        session.addPlayer("p2", new Position(0, 1), Direction.EAST);
        sessions.save(gameId, session);

        presence.recordActivity(gameId, "p1");
        presence.recordActivity(gameId, "p2");

        // Backdate BOTH players beyond the 20-second disconnect threshold.
        @SuppressWarnings("unchecked")
        var lastSeenByGame = (ConcurrentHashMap<UUID, ConcurrentHashMap<String, Instant>>)
                ReflectionTestUtils.getField(presence, "lastSeenByGame");
        assertNotNull(lastSeenByGame);
        lastSeenByGame.get(gameId).put("p1", Instant.now().minusSeconds(30));
        lastSeenByGame.get(gameId).put("p2", Instant.now().minusSeconds(30));

        presence.sweepDisconnectedPlayers();

        verify(mockGameService).tickPauseTimers(gameId);
        verify(mockGameService, never()).handleDisconnectedPlayerTimeout(eq(gameId), anyString());
    }
}
