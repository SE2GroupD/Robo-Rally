package com.groupd.roborally.room.service;

import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import com.groupd.roborally.room.messaging.RoomAccessRevoker;
import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class AutomaticStartTests {
    private final InMemoryRoomRepository repository = new InMemoryRoomRepository();
    private final RoomEventPublisher events = mock(RoomEventPublisher.class);
    private final DefaultRoomService rooms = new DefaultRoomService(new DefaultMapLayoutService(),
            repository, events, new RoomCoordinator(), mock(RoomAccessRevoker.class));

    @ParameterizedTest
    @CsvSource({"extra-crispy, 6", "burnout, 2"})
    void assignsOnlyDistinctAvailableRobotsAndMapSpawnsWhenNobodyHasSelected(String map, int seats) {
        GameRoom lobby = fullLobby(seats);
        GameRoom selected = rooms.selectMap(lobby.gameId(), "host", map);
        GameRoom started = rooms.startRoom(lobby.gameId(), "host", true);

        assertThat(started.status()).isEqualTo(RoomStatus.STARTED);
        assertThat(started.players()).hasSize(seats);
        assertThat(started.players()).extracting(RoomPlayer::playerId)
                .containsExactlyElementsOf(lobby.players().stream().map(RoomPlayer::playerId).toList());
        assertValidAssignments(started, rooms.createGameMap(selected).getSpawnPositions());
    }

    @Test
    void fillsOnlyMissingFieldsUsingSelectionsMadeSinceTheFirstRequest() {
        GameRoom lobby = fullLobby(4);
        List<Position> spawns = rooms.createGameMap(lobby).getSpawnPositions();
        assertRejectedWithoutChanges(lobby, "host", false, 409);

        rooms.selectRobot(lobby.gameId(), "p1", 6);
        rooms.selectStart(lobby.gameId(), "p2", spawns.getLast(), lobby.mapId());
        rooms.selectRobot(lobby.gameId(), "p3", 3);
        rooms.selectStart(lobby.gameId(), "p3", spawns.getFirst(), lobby.mapId());
        GameRoom latest = rooms.setRobotName(lobby.gameId(), "p1", "Sparky");

        GameRoom started = rooms.startRoom(lobby.gameId(), "host", true);
        assertValidAssignments(started, spawns);
        assertThat(started.players().get(1).avatarId()).isEqualTo(6);
        assertThat(started.players().get(1).robotName()).isEqualTo("Sparky");
        assertThat(started.players().get(2).startPosition()).isEqualTo(spawns.getLast());
        assertThat(started.players().get(3)).isEqualTo(latest.players().get(3));
    }

    @Test
    void confirmationPreservesAFullManualSetupCompletedWhileTheDialogWasOpen() {
        GameRoom lobby = fullLobby(2);
        assertRejectedWithoutChanges(lobby, "host", false, 409);

        GameRoom changedMap = rooms.selectMap(lobby.gameId(), "host", "burnout");
        var spawns = rooms.createGameMap(changedMap).getSpawnPositions();
        rooms.selectRobot(lobby.gameId(), "host", 4);
        rooms.selectRobot(lobby.gameId(), "p1", 1);
        rooms.selectStart(lobby.gameId(), "host", spawns.getLast(), changedMap.mapId());
        var ready = rooms.selectStart(lobby.gameId(), "p1", spawns.getFirst(), changedMap.mapId());

        var started = rooms.startRoom(lobby.gameId(), "host", true);
        assertThat(started.status()).isEqualTo(RoomStatus.STARTED);
        assertThat(started.mapId()).isEqualTo(changedMap.mapId());
        assertThat(started.players()).isEqualTo(ready.players());
    }

    @Test
    void confirmationRequiresAnAuthenticatedHostAndAtLeastTwoPlayersAfterMembershipChanges() {
        GameRoom lobby = fullLobby(3);
        assertRejectedWithoutChanges(lobby, "p1", true, 403);
        assertRejectedWithoutChanges(lobby, "outsider", true, 403);
        rooms.leaveRoom(lobby.gameId(), "p2");
        assertRejectedWithoutChanges(rooms.getRoom(lobby.gameId(), "host"), "host", false, 409);
        rooms.leaveRoom(lobby.gameId(), "p1");
        assertRejectedWithoutChanges(rooms.getRoom(lobby.gameId(), "host"), "host", true, 409);

        rooms.joinRoom(lobby.roomCode(), "New guest", "replacement");
        var started = rooms.startRoom(lobby.gameId(), "host", true);
        assertThat(started.status()).isEqualTo(RoomStatus.STARTED);
        assertThat(started.maxPlayers()).isEqualTo(3);
        assertThat(started.players()).extracting(RoomPlayer::playerId).containsExactly("host", "replacement");
        assertValidAssignments(started, rooms.createGameMap(started).getSpawnPositions());
    }

    @Test
    void simultaneousConfirmationsReturnTheSameAssignmentsAndPublishOneRoomUpdate() throws Exception {
        GameRoom lobby = fullLobby(2);
        clearInvocations(events);
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<GameRoom> confirm = () -> {
                start.await();
                return rooms.startRoom(lobby.gameId(), "host", true);
            };
            var first = executor.submit(confirm);
            var second = executor.submit(confirm);
            start.countDown();
            GameRoom started = first.get(5, TimeUnit.SECONDS);
            assertThat(second.get(5, TimeUnit.SECONDS)).isEqualTo(started);
            assertThat(rooms.getRoom(lobby.gameId(), "p1")).isEqualTo(started);
            assertThat(rooms.startRoom(lobby.gameId(), "host")).isEqualTo(started);
            assertThat(started.status()).isEqualTo(RoomStatus.STARTED);
            verify(events).publishRoomUpdated(lobby.gameId());
        }
    }

    @Test
    void aRobotChoiceRacingConfirmationIsEitherPreservedOrRejectedAfterStart() throws Exception {
        GameRoom lobby = fullLobby(2);
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var choice = executor.submit(() -> {
                start.await();
                try {
                    rooms.selectRobot(lobby.gameId(), "p1", 4);
                    return true;
                } catch (ResponseStatusException rejected) {
                    assertThat(rejected.getStatusCode().value()).isEqualTo(409);
                    return false;
                }
            });
            var confirmation = executor.submit(() -> {
                start.await();
                return rooms.startRoom(lobby.gameId(), "host", true);
            });
            start.countDown();
            GameRoom started = confirmation.get(5, TimeUnit.SECONDS);
            if (choice.get(5, TimeUnit.SECONDS)) {
                assertThat(started.players().getLast().avatarId()).isEqualTo(4);
            }
            assertValidAssignments(started, rooms.createGameMap(started).getSpawnPositions());
            assertThat(rooms.getRoom(lobby.gameId(), "host")).isEqualTo(started);
        }
    }

    private static Stream<List<RoomPlayer>> invalidSelections() {
        Position valid = new Position(1, 1);
        return Stream.of(
                List.of(new RoomPlayer("host", "Host", 7), new RoomPlayer("p1", "Guest", null)),
                List.of(new RoomPlayer("host", "Host", 2), new RoomPlayer("p1", "Guest", 2)),
                List.of(new RoomPlayer("host", "Host", null, new Position(-1, -1)), new RoomPlayer("p1", "Guest", null)),
                List.of(new RoomPlayer("host", "Host", null, valid), new RoomPlayer("p1", "Guest", null, valid)));
    }

    @ParameterizedTest
    @MethodSource("invalidSelections")
    void refusesInvalidStoredReservationsWithoutOverwritingThem(List<RoomPlayer> players) {
        GameRoom lobby = fullLobby(2);
        var invalid = new GameRoom(lobby.gameId(), lobby.roomCode(), "host", players, RoomStatus.WAITING,
                false, lobby.mapId(), 2);
        repository.save(invalid);
        assertRejectedWithoutChanges(invalid, "host", true, 409);
    }

    @ParameterizedTest(name = "{0} players with {1} spawn tiles")
    @CsvSource({"7, 7", "3, 2", "7, 6"})
    void insufficientRobotsOrSpawnsLeaveEverySelectionUntouched(int count, int spawnCount) {
        // Model a stale stored roster that no longer fits the available board or robot pool.
        GameRoom lobby = rooms.createRoom("Host", "host", false, 2);
        var players = IntStream.range(0, count)
                .mapToObj(i -> new RoomPlayer(i == 0 ? "host" : "p" + i, "Player " + i, i == 0 ? 1 : null))
                .toList();
        var stale = new GameRoom(lobby.gameId(), lobby.roomCode(), "host", players, RoomStatus.WAITING,
                false, lobby.mapId(), count);
        repository.save(stale);
        var spawns = IntStream.range(0, spawnCount).mapToObj(i -> new Position(i, 0)).toList();
        var service = spy(rooms);
        doReturn(new GameMap(spawnCount, 1, List.of(), spawns)).when(service).createGameMap(stale);
        clearInvocations(events);
        var failure = assertThrows(ResponseStatusException.class, () -> service.startRoom(stale.gameId(), "host", true));
        assertThat(failure.getStatusCode().value()).isEqualTo(409);
        assertThat(repository.findById(stale.gameId())).isEqualTo(stale);
        verifyNoInteractions(events);
    }

    private GameRoom fullLobby(int seats) {
        GameRoom lobby = rooms.createRoom("Host", "host", false, seats);
        for (int i = 1; i < seats; i++) {
            rooms.joinRoom(lobby.roomCode(), "Guest " + i, "p" + i);
        }
        return rooms.getRoom(lobby.gameId(), "host");
    }

    private void assertRejectedWithoutChanges(GameRoom lobby, String requester, boolean confirmed, int status) {
        clearInvocations(events);
        var failure = assertThrows(ResponseStatusException.class,
                () -> rooms.startRoom(lobby.gameId(), requester, confirmed));
        assertThat(failure.getStatusCode().value()).isEqualTo(status);
        assertThat(repository.findById(lobby.gameId())).isEqualTo(lobby);
        verifyNoInteractions(events);
    }

    private void assertValidAssignments(GameRoom room, List<Position> spawns) {
        assertThat(room.players()).extracting(RoomPlayer::avatarId).doesNotHaveDuplicates()
                .allSatisfy(id -> assertThat(id).isBetween(1, 6));
        assertThat(room.players()).extracting(RoomPlayer::startPosition).doesNotHaveDuplicates()
                .allSatisfy(position -> assertThat(position).isIn(spawns));
    }
}
