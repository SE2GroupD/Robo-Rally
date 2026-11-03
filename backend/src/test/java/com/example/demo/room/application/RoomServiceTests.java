package com.example.demo.room.application;

import com.example.demo.game.application.GameEventPublisher;
import com.example.demo.game.application.GameServiceImpl;
import com.example.demo.maps.application.MapLayoutService;

import com.example.demo.room.domain.GameRoom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashSet;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

class RoomServiceTests {
    private final String hostId = "host-123";
    private final String guestId = "guest-456";
    private RoomService service;

    @BeforeEach
    void setUp() {
        service = new RoomServiceImpl();
    }

    @Test
    void hostCanPublishAndHideTheSameRoom() {
        PublicRoomService publicRooms = new PublicRoomServiceImpl(service);
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        assertFalse(publicRooms.isPublic(room.gameId()));
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> publicRooms.setVisibility(room.gameId(), guestId, true)).getStatusCode().value());
        GameRoom published = publicRooms.setVisibility(room.gameId(), hostId, true);
        assertEquals(room.roomCode(), published.roomCode());
        assertEquals(2, published.players().size());
        assertTrue(publicRooms.isPublic(room.gameId()));
        assertEquals(room.gameId(), publicRooms.listPublicRooms().getFirst().room().gameId());
        publicRooms.setVisibility(room.gameId(), hostId, false);
        assertTrue(publicRooms.listPublicRooms().isEmpty());
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> publicRooms.joinPublicRoom(room.gameId(), "Other", "other")).getStatusCode().value());
    }

    @Test
    void repeatedStartIsSafeWhenReadyAndRejectsAlone() {
        GameRoom room = service.createRoom("Host", hostId, false, 2);
        var soloError = assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), hostId));
        assertEquals(409, soloError.getStatusCode().value());

        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.selectRobot(room.gameId(), hostId, 1);
        service.selectRobot(room.gameId(), guestId, 2);
        service.selectStart(room.gameId(), hostId, new com.example.demo.game.domain.Position(1, 1), room.mapId());
        service.selectStart(room.gameId(), guestId, new com.example.demo.game.domain.Position(0, 3), room.mapId());

        assertEquals(com.example.demo.room.domain.RoomStatus.STARTED,
                service.startRoom(room.gameId(), room.hostPlayerId()).status());
        assertEquals(com.example.demo.room.domain.RoomStatus.STARTED,
                service.startRoom(room.gameId(), room.hostPlayerId()).status());
        var error = assertThrows(ResponseStatusException.class,
                () -> service.joinRoom(room.roomCode(), "Late guest", "late-id"));
        assertEquals(409, error.getStatusCode().value());
    }

    @Test
    void guestLeavesWithoutClosingRoomAndHostClosesIt() {
        GameRoom room = service.createRoom("Host", hostId);
        var joined = service.joinRoom(room.roomCode(), "Guest", guestId);

        assertEquals(2, service.getRoom(room.gameId(), room.hostPlayerId()).players().size());
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), guestId)).getStatusCode().value());

        service.leaveRoom(room.gameId(), guestId);
        assertEquals(1, service.getRoom(room.gameId(), room.hostPlayerId()).players().size());
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.getRoom(room.gameId(), guestId)).getStatusCode().value());

        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), room.hostPlayerId())).getStatusCode().value());

        service.leaveRoom(room.gameId(), room.hostPlayerId());
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> service.getRoom(room.gameId(), room.hostPlayerId())).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> service.joinRoom(room.roomCode(), "Guest", guestId)).getStatusCode().value());
    }

    @Test
    void unknownPlayersCannotReadStartOrLeave() {
        GameRoom room = service.createRoom("Host", hostId);
        String outsider = "outsider-id";

        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.getRoom(room.gameId(), outsider)).getStatusCode().value());
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), outsider)).getStatusCode().value());
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.leaveRoom(room.gameId(), outsider)).getStatusCode().value());
        assertEquals(com.example.demo.room.domain.RoomStatus.WAITING,
                service.getRoom(room.gameId(), room.hostPlayerId()).status());
    }

    @Test
    void joinsExistingRoomWithNormalizedCodeAndPreservesHost() {
        GameRoom original = service.createRoom("Host", hostId);
        GameRoom joined = service.joinRoom(" " + original.roomCode().toLowerCase(java.util.Locale.ROOT) + " ",
                " Guest ", guestId);

        assertEquals(original.gameId(), joined.gameId());
        assertEquals(original.hostPlayerId(), joined.hostPlayerId());
        assertEquals(2, joined.players().size());
        assertEquals("Guest", joined.players().getLast().playerName());
        assertNotEquals(joined.hostPlayerId(), joined.players().getLast().playerId());
        assertEquals(1, original.players().size());

        assertEquals(3, service.joinRoom(original.roomCode(), "Guest 2", "guest-789").players().size());
    }

    @Test
    void rejectsInvalidJoinInputAndUnknownRooms() {
        for (String code : new String[] { null, "", "  ", "ABC", "!!!!!!" }) {
            var error = assertThrows(ResponseStatusException.class, () -> service.joinRoom(code, "Guest", guestId));
            assertEquals(400, error.getStatusCode().value());
        }
        for (String name : new String[] { null, "", "  " }) {
            var error = assertThrows(ResponseStatusException.class, () -> service.joinRoom("ABC234", name, guestId));
            assertEquals(400, error.getStatusCode().value());
        }
        var missing = assertThrows(ResponseStatusException.class, () -> service.joinRoom("ABC234", "Guest", guestId));
        assertEquals(404, missing.getStatusCode().value());
    }

    @Test
    void concurrentJoinsAreRetainedAndOtherRoomsAreUnaffected() throws Exception {
        GameRoom room = service.createRoom("Host", hostId);
        GameRoom other = service.createRoom("Other host", "other-host-id");

        List<Callable<GameRoom>> tasks = IntStream.range(0, 4)
                .mapToObj(i -> (Callable<GameRoom>) () -> service.joinRoom(room.roomCode(), "Guest", "guest-" + i))
                .toList();

        try (var executor = Executors.newFixedThreadPool(8)) {
            var guestIds = new HashSet<String>();
            for (var result : executor.invokeAll(tasks)) {
                assertTrue(guestIds.add(result.get().players().getLast().playerId()));
            }
            GameRoom finalRoom = service.joinRoom(room.roomCode(), "Last guest", "last-guest");
            assertEquals(6, finalRoom.players().size());
            assertTrue(finalRoom.players().stream().map(p -> p.playerId()).toList().containsAll(guestIds));
            assertEquals(2, service.joinRoom(other.roomCode(), "Other guest", guestId).players().size());
        }
    }

    @Test
    void createsRoomWithItsHostAndTrimsName() {
        GameRoom room = service.createRoom("  Guest_1234  ", hostId);
        assertNotNull(room.gameId());
        assertTrue(room.roomCode().matches("[A-HJ-NP-Z2-9]{6}"));
        assertEquals(1, room.players().size());
        assertEquals(room.hostPlayerId(), room.players().getFirst().playerId());
        assertEquals("Guest_1234", room.players().getFirst().playerName());
        assertThrows(UnsupportedOperationException.class, () -> room.players().clear());
    }

    @Test
    void rejectsMissingBlankAndMalformedInput() {
        for (String name : new String[] { null, "", " \t\n " }) {
            var error = assertThrows(ResponseStatusException.class, () -> service.createRoom(name, hostId));
            assertEquals(400, error.getStatusCode().value());
        }
    }

    @Test
    void concurrentCreationsHaveDistinctCodesRoomsAndPlayers() throws Exception {
        List<Callable<GameRoom>> tasks = IntStream.range(0, 200)
                .mapToObj(i -> (Callable<GameRoom>) () -> service.createRoom("Guest", "host-" + i))
                .toList();

        try (var executor = Executors.newFixedThreadPool(8)) {
            var codes = new HashSet<String>();
            var gameIds = new HashSet<java.util.UUID>();
            var playerIds = new HashSet<String>();

            for (var result : executor.invokeAll(tasks)) {
                GameRoom room = result.get();
                assertTrue(codes.add(room.roomCode()));
                assertTrue(gameIds.add(room.gameId()));
                assertTrue(playerIds.add(room.hostPlayerId()));
            }
        }
    }

        @Test
    void selectStartAssignsValidSpawnPointSuccessfully() {
        GameRoom room = service.createRoom("Host", hostId);
        com.example.demo.game.domain.Position validSpawn = new com.example.demo.game.domain.Position(1, 1);

        GameRoom updated = service.selectStart(room.gameId(), hostId, validSpawn, room.mapId());

        assertEquals(validSpawn, updated.players().getFirst().startPosition());
    }

    @Test
    void selectStartRejectsTileAlreadyTakenByAnotherPlayer() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);

        com.example.demo.game.domain.Position sharedSpawn = new com.example.demo.game.domain.Position(1, 1);
        service.selectStart(room.gameId(), hostId, sharedSpawn, room.mapId());

        // Le guest tente de choisir la même case
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.selectStart(room.gameId(), guestId, sharedSpawn, room.mapId()));

        assertEquals(409, exception.getStatusCode().value(), "Expected 409 CONFLICT for already taken tile");
    }

    @Test
    void selectStartRejectsNonSpawnCoordinates() {
        GameRoom room = service.createRoom("Host", hostId);

        // Position (0, 0) est une case normale (pas un spawner)
        com.example.demo.game.domain.Position invalidSpawn = new com.example.demo.game.domain.Position(0, 0);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.selectStart(room.gameId(), hostId, invalidSpawn, room.mapId()));

        assertEquals(400, exception.getStatusCode().value(), "Expected 400 BAD_REQUEST for invalid spawn position");
    }

    @Test
    void allowsPlayerToChangeTheirOwnSelection() {
        GameRoom room = service.createRoom("Host", hostId);
        com.example.demo.game.domain.Position firstChoice = new com.example.demo.game.domain.Position(1, 1);
        com.example.demo.game.domain.Position secondChoice = new com.example.demo.game.domain.Position(0, 3);

        service.selectStart(room.gameId(), hostId, firstChoice, room.mapId());
        GameRoom updated = service.selectStart(room.gameId(), hostId, secondChoice, room.mapId());

        assertEquals(secondChoice, updated.players().getFirst().startPosition());
    }

    @Test
    void gameplayUsesTheReservedSpawnOnTheRoomMap() {
        var room = service.createRoom("Host", hostId, false, 2);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.selectRobot(room.gameId(), hostId, 1);
        service.selectRobot(room.gameId(), guestId, 2);
        var spawn = new com.example.demo.game.domain.Position(0, 3);
        service.selectStart(room.gameId(), hostId, spawn, room.mapId());
        service.selectStart(room.gameId(), guestId, new com.example.demo.game.domain.Position(1, 1), room.mapId());
        service.startRoom(room.gameId(), hostId);

        var state = new GameServiceImpl(service, org.mockito.Mockito.mock(GameEventPublisher.class)).getBoardState(room.gameId(), hostId);
        assertEquals(room.mapId(), state.layout().id());
        assertEquals(spawn.x(), state.robots().getFirst().x());
        assertEquals(spawn.y(), state.robots().getFirst().y());
    }

    @Test
    void startRoomRejectsWhenLessThanTwoPlayers() {
        GameRoom room = service.createRoom("Host", hostId);
        service.selectRobot(room.gameId(), hostId, 1);
        service.selectStart(room.gameId(), hostId, new com.example.demo.game.domain.Position(1, 1), room.mapId());

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), hostId));
        assertEquals(409, ex.getStatusCode().value());
    }

    @Test
    void startRoomRejectsUntilEverySeatTheHostOpenedIsFilled() {
        GameRoom room = service.createRoom("Host", hostId, false, 3);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.selectRobot(room.gameId(), hostId, 1);
        service.selectRobot(room.gameId(), guestId, 2);
        service.selectStart(room.gameId(), hostId, new com.example.demo.game.domain.Position(1, 1), room.mapId());
        service.selectStart(room.gameId(), guestId, new com.example.demo.game.domain.Position(0, 3), room.mapId());

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), hostId));
        assertEquals(409, ex.getStatusCode().value());
        assertEquals("The room is set for 3 players, only 2 have joined.", ex.getReason());

        service.setMaxPlayers(room.gameId(), hostId, 2);
        assertEquals(com.example.demo.room.domain.RoomStatus.STARTED, service.startRoom(room.gameId(), hostId).status());
    }

    @Test
    void startRoomRejectsWhenSetupIsIncomplete() {
        GameRoom room = service.createRoom("Host", hostId, false, 2);
        service.joinRoom(room.roomCode(), "Guest", guestId);

        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), hostId)).getStatusCode().value());

        service.selectRobot(room.gameId(), hostId, 1);
        service.selectStart(room.gameId(), hostId, new com.example.demo.game.domain.Position(1, 1), room.mapId());
        service.selectRobot(room.gameId(), guestId, 2);

        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.startRoom(room.gameId(), hostId)).getStatusCode().value());

        service.selectStart(room.gameId(), guestId, new com.example.demo.game.domain.Position(0, 3), room.mapId());
        assertEquals(com.example.demo.room.domain.RoomStatus.STARTED,
                service.startRoom(room.gameId(), hostId).status());
    }

    @Test
    void startRoomAllowsSoloForTrainingRun() {
        GameRoom trainingRoom = service.createRoom("SoloPilot", hostId, true);
        GameRoom started = service.startRoom(trainingRoom.gameId(), hostId);
        assertEquals(com.example.demo.room.domain.RoomStatus.STARTED, started.status());
        assertNotNull(started.players().getFirst().avatarId());
        assertNotNull(started.players().getFirst().startPosition());
    }
    @Test
    void listsWaitingPublicRoomsIncludingFullOnes() {
        PublicRoomService publicRooms = new PublicRoomServiceImpl(service);
        GameRoom publicRoom = service.createRoom("Host", hostId);
        publicRooms.setVisibility(publicRoom.gameId(), hostId, true);
        GameRoom privateRoom = service.createRoom("Private host", "private-host");

        assertEquals(1, publicRooms.listPublicRooms().size());
        assertEquals(publicRoom.gameId(), publicRooms.listPublicRooms().getFirst().room().gameId());
        assertEquals("Host's battle room", publicRooms.listPublicRooms().getFirst().roomName());
        assertFalse(publicRooms.listPublicRooms().stream().anyMatch(room -> room.room().gameId().equals(privateRoom.gameId())));

        for (int index = 1; index < 6; index++) {
            publicRooms.joinPublicRoom(publicRoom.gameId(), "Guest " + index, "guest-" + index);
        }
        assertEquals(6, publicRooms.listPublicRooms().getFirst().room().players().size());
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> publicRooms.joinPublicRoom(publicRoom.gameId(), "Late guest", "late-guest")).getStatusCode().value());
    }

    @Test
    void joiningPublicRoomsKeepsPrivateRoomsOnTheExistingJoinFlow() {
        PublicRoomService publicRooms = new PublicRoomServiceImpl(service);
        GameRoom publicRoom = service.createRoom("Host", hostId);
        publicRooms.setVisibility(publicRoom.gameId(), hostId, true);
        GameRoom privateRoom = service.createRoom("Private host", "private-host");

        assertEquals(2, publicRooms.joinPublicRoom(publicRoom.gameId(), "Guest", guestId).players().size());
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> publicRooms.joinPublicRoom(privateRoom.gameId(), "Guest", guestId)).getStatusCode().value());
        assertEquals(2, service.joinRoom(privateRoom.roomCode(), "Guest", guestId).players().size());
    }

    @Test
    void publicRoomRemainsListedWhenAGuestLeavesAndClosesWhenTheHostLeaves() {
        PublicRoomService publicRooms = new PublicRoomServiceImpl(service);
        GameRoom publicRoom = service.createRoom("Host", hostId);
        publicRooms.setVisibility(publicRoom.gameId(), hostId, true);
        publicRooms.joinPublicRoom(publicRoom.gameId(), "Guest", guestId);

        service.leaveRoom(publicRoom.gameId(), guestId);
        assertEquals(1, publicRooms.listPublicRooms().size());
        assertEquals(1, publicRooms.listPublicRooms().getFirst().room().players().size());

        service.leaveRoom(publicRoom.gameId(), hostId);
        assertTrue(publicRooms.listPublicRooms().isEmpty());
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> service.getRoom(publicRoom.gameId(), hostId)).getStatusCode().value());
    }

    @Test
    void newRoomsAllowSixPlayers() {
        assertEquals(6, service.createRoom("Host", hostId).maxPlayers());
    }

    @Test
    void hostChoosesThePlayerLimitWhenCreatingARoom() {
        assertEquals(3, service.createRoom("Host", hostId, false, 3).maxPlayers());
        assertEquals(2, service.createRoom("Host", "host-2", false, 2).maxPlayers());
        for (int invalid : new int[] {1, 7}) {
            assertEquals(400, assertThrows(ResponseStatusException.class,
                    () -> service.createRoom("Host", "host-3", false, invalid)).getStatusCode().value());
        }
    }

    @Test
    void hostCanChangeThePlayerLimitWhileWaiting() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);

        GameRoom limited = service.setMaxPlayers(room.gameId(), hostId, 3);
        assertEquals(3, limited.maxPlayers());
        assertEquals(2, limited.players().size());
        assertEquals(3, service.getRoom(room.gameId(), guestId).maxPlayers());
        assertEquals(2, service.setMaxPlayers(room.gameId(), hostId, 2).maxPlayers());
        assertEquals(6, service.setMaxPlayers(room.gameId(), hostId, 6).maxPlayers());
    }

    @Test
    void joiningAFullRoomReportsTheLimit() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.setMaxPlayers(room.gameId(), hostId, 2);

        var error = assertThrows(com.example.demo.room.domain.RoomFullException.class,
                () -> service.joinRoom(room.roomCode(), "Late", "late"));
        assertEquals(409, error.getStatusCode().value());
        assertEquals("This room is full (2 / 2).", error.getReason());
        assertEquals(2, error.getPlayerCount());
        assertEquals(2, error.getMaxPlayers());
        assertEquals(guestId, service.joinRoom(room.roomCode(), "Guest", guestId).players().getLast().playerId());
    }

    @Test
    void playerLimitChangesAreValidated() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.joinRoom(room.roomCode(), "Third", "third");

        assertLimitStatus(403, room, guestId, 4);
        assertLimitStatus(400, room, hostId, 1);
        assertLimitStatus(400, room, hostId, 7);
        var tooFew = assertThrows(ResponseStatusException.class, () -> service.setMaxPlayers(room.gameId(), hostId, 2));
        assertEquals(409, tooFew.getStatusCode().value());
        assertEquals("3 players already joined.", tooFew.getReason());
        assertEquals(6, service.getRoom(room.gameId(), hostId).maxPlayers());

        GameRoom training = service.createRoom("Solo", "solo", true);
        assertLimitStatus(409, training, "solo", 2);
    }

    @Test
    void playerLimitIsLockedOnceTheGameStarts() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.setMaxPlayers(room.gameId(), hostId, 2);
        service.selectRobot(room.gameId(), hostId, 1);
        service.selectRobot(room.gameId(), guestId, 2);
        service.selectStart(room.gameId(), hostId, new com.example.demo.game.domain.Position(1, 1), room.mapId());
        service.selectStart(room.gameId(), guestId, new com.example.demo.game.domain.Position(0, 3), room.mapId());

        GameRoom started = service.startRoom(room.gameId(), hostId);
        assertEquals(2, started.maxPlayers());
        assertLimitStatus(409, room, hostId, 4);
        service.leaveRoom(room.gameId(), guestId);
        assertEquals(2, service.getRoom(room.gameId(), hostId).maxPlayers());
    }

    @Test
    void playersGetFreeRulebookRobotNamesByDefault() {
        GameRoom room = service.createRoom("Host", hostId);
        service.setRobotName(room.gameId(), hostId, "hulk X90");
        GameRoom joined = service.joinRoom(room.roomCode(), "Guest", guestId);

        assertEquals(List.of("hulk X90", "Hammer Bot"), joined.players().stream().map(p -> p.robotName()).toList());
        GameRoom full = service.joinRoom(room.roomCode(), "Third", "third");
        assertEquals("Smash Bot", full.players().get(2).robotName());
    }

    @Test
    void playersCanRenameTheirRobotWhileTheRoomIsWaiting() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);

        GameRoom renamed = service.setRobotName(room.gameId(), guestId, "  Smash Bot  ");
        assertEquals("Hammer Bot", renamed.players().get(0).robotName());
        assertEquals("Smash Bot", renamed.players().get(1).robotName());
        assertEquals("Guest", renamed.players().get(1).playerName());
        assertEquals("SMASH BOT", service.setRobotName(room.gameId(), guestId, "SMASH BOT").players().get(1).robotName());
        assertEquals(20, service.setRobotName(room.gameId(), guestId, "x".repeat(20)).players().get(1).robotName().length());
    }

    @Test
    void invalidAndClashingRobotNamesAreRejected() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);

        for (String invalid : new String[] {null, "", "   ", "x".repeat(21)}) {
            var error = assertThrows(ResponseStatusException.class,
                    () -> service.setRobotName(room.gameId(), guestId, invalid));
            assertEquals(400, error.getStatusCode().value());
            assertEquals("Robot name must be 1 to 20 characters.", error.getReason());
        }
        var clash = assertThrows(ResponseStatusException.class,
                () -> service.setRobotName(room.gameId(), guestId, " hammer bot "));
        assertEquals(409, clash.getStatusCode().value());
        assertEquals("Another robot in this room is already called hammer bot.", clash.getReason());
        assertEquals("Hulk x90", service.getRoom(room.gameId(), guestId).players().get(1).robotName());
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.setRobotName(room.gameId(), "stranger", "Rusty")).getStatusCode().value());
    }

    @Test
    void robotNamesSurviveSetupAndLockWhenTheGameStarts() {
        GameRoom room = service.createRoom("Host", hostId, false, 2);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.setRobotName(room.gameId(), guestId, "Rusty");
        service.selectMap(room.gameId(), hostId, "burnout");
        service.selectMap(room.gameId(), hostId, room.mapId());
        service.selectRobot(room.gameId(), hostId, 1);
        service.selectRobot(room.gameId(), guestId, 2);
        service.selectStart(room.gameId(), hostId, new com.example.demo.game.domain.Position(1, 1), room.mapId());
        service.selectStart(room.gameId(), guestId, new com.example.demo.game.domain.Position(0, 3), room.mapId());

        GameRoom started = service.startRoom(room.gameId(), hostId);
        assertEquals(List.of("Hammer Bot", "Rusty"), started.players().stream().map(p -> p.robotName()).toList());
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.setRobotName(room.gameId(), guestId, "Late")).getStatusCode().value());

        GameRoom training = service.createRoom("Solo", "solo", true);
        service.setRobotName(training.gameId(), "solo", "Trainee");
        assertEquals("Trainee", service.startRoom(training.gameId(), "solo").players().getFirst().robotName());
    }

    @Test
    void suggestionsNeverOverlapWithAnotherPlayersRobotAndDoNotRepeat() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        service.setRobotName(room.gameId(), guestId, "Bolt Bandit");
        String guestSuggestion = service.suggestRobotName(room.gameId(), guestId);

        var seen = new java.util.HashSet<String>();
        String previous = null;
        for (int i = 0; i < 250; i++) {
            String suggestion = service.suggestRobotName(room.gameId(), hostId);
            assertTrue(com.example.demo.room.domain.RobotNamePool.NAMES.contains(suggestion));
            assertNotEquals("Bolt Bandit", suggestion);
            assertNotEquals(guestSuggestion, suggestion);
            assertNotEquals(previous, suggestion);
            // The first round offers every free name once before any comes back.
            if (i < 98) assertTrue(seen.add(suggestion), suggestion + " repeated early");
            previous = suggestion;
        }
    }

    @Test
    void pendingSuggestionsAreHeldUntilSavedReplacedOrReleased() {
        GameRoom room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);
        String guestSuggestion = service.suggestRobotName(room.gameId(), guestId);

        assertEquals(List.of(
                        new com.example.demo.room.domain.ReservedRobotName(hostId, "Hammer Bot"),
                        new com.example.demo.room.domain.ReservedRobotName(guestId, "Hulk x90"),
                        new com.example.demo.room.domain.ReservedRobotName(guestId, guestSuggestion)),
                service.reservedRobotNames(service.getRoom(room.gameId(), hostId)));
        var clash = assertThrows(ResponseStatusException.class,
                () -> service.setRobotName(room.gameId(), hostId, guestSuggestion.toUpperCase()));
        assertEquals(409, clash.getStatusCode().value());

        service.setRobotName(room.gameId(), guestId, guestSuggestion);
        assertEquals(2, service.reservedRobotNames(service.getRoom(room.gameId(), hostId)).size());

        service.suggestRobotName(room.gameId(), guestId);
        service.leaveRoom(room.gameId(), guestId);
        assertEquals(1, service.reservedRobotNames(service.getRoom(room.gameId(), hostId)).size());

        service.suggestRobotName(room.gameId(), hostId);
        service.leaveRoom(room.gameId(), hostId);
        // A closed room keeps no pending suggestions.
        assertEquals(List.of(new com.example.demo.room.domain.ReservedRobotName(hostId, "Hammer Bot")),
                service.reservedRobotNames(room));
    }

    @Test
    void suggestionsAreOnlyForPlayersInAWaitingRoom() {
        GameRoom training = service.createRoom("Solo", "solo", true);
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.suggestRobotName(training.gameId(), "stranger")).getStatusCode().value());
        service.startRoom(training.gameId(), "solo");
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.suggestRobotName(training.gameId(), "solo")).getStatusCode().value());
    }

    private void assertLimitStatus(int expected, GameRoom room, String playerId, int maxPlayers) {
        assertEquals(expected, assertThrows(ResponseStatusException.class,
                () -> service.setMaxPlayers(room.gameId(), playerId, maxPlayers)).getStatusCode().value());
    }

    @Test
    void theServiceTellsTheLobbyWhenRobotNamesChange() {
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        var rooms = new RoomServiceImpl(new MapLayoutService(), messaging);
        GameRoom room = rooms.createRoom("Host", hostId);
        String topic = "/topic/room/" + room.gameId() + "/robot-names";

        rooms.joinRoom(room.roomCode(), "Guest", guestId);
        rooms.suggestRobotName(room.gameId(), guestId);
        rooms.setRobotName(room.gameId(), guestId, "Rusty");
        rooms.leaveRoom(room.gameId(), guestId);
        // Join, suggestion, rename and leave each send the room's names; the host leaving closes the room instead.
        rooms.leaveRoom(room.gameId(), hostId);
        verify(messaging, times(4)).convertAndSend(eq(topic), anyList());
    }
}
