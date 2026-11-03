package com.example.demo.room.application;

import com.example.demo.maps.application.MapLayoutService;

import com.example.demo.room.api.PlayerKickedEvent;
import com.example.demo.room.domain.PlayerKickedException;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.room.domain.KickReason;
import com.example.demo.game.domain.Position;
import com.example.demo.room.domain.RoomStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

class KickPlayerTests {
    private final String hostId = "host-123";
    private final String guestId = "guest-456";
    private SimpMessagingTemplate messaging;
    private RoomServiceImpl service;
    private GameRoom room;

    @BeforeEach
    void setUp() {
        messaging = mock(SimpMessagingTemplate.class);
        service = new RoomServiceImpl(new MapLayoutService(), messaging);
        room = service.createRoom("Host", hostId);
        service.joinRoom(room.roomCode(), "Guest", guestId);
    }

    @Test
    void theHostKicksAGuestAndFreesTheirRobotAndStartTile() {
        service.selectRobot(room.gameId(), guestId, 2);
        Position start = new Position(1, 1);
        service.selectStart(room.gameId(), guestId, start, room.mapId());

        GameRoom updated = service.kickPlayer(room.gameId(), hostId, guestId, KickReason.INACTIVE);

        assertEquals(1, updated.players().size());
        assertEquals(hostId, updated.players().getFirst().playerId());
        assertTrue(service.startTiles(updated).stream().noneMatch(tile -> tile.occupyingPlayerId() != null));
        // The robot and the start tile can be taken again.
        service.selectRobot(room.gameId(), hostId, 2);
        service.selectStart(room.gameId(), hostId, start, room.mapId());

        String topic = "/topic/room/" + room.gameId();
        verify(messaging).convertAndSend(topic + "/kicked", new PlayerKickedEvent(guestId, KickReason.INACTIVE));
        // Join and kick each send the room's robot names.
        verify(messaging, times(2)).convertAndSend(eq(topic + "/robot-names"), anyList());
    }

    @Test
    void theKickedPlayerIsToldWhyWhenTheyAskForTheRoom() {
        service.kickPlayer(room.gameId(), hostId, guestId, KickReason.INAPPROPRIATE_NAME);

        var kicked = assertThrows(PlayerKickedException.class, () -> service.getRoom(room.gameId(), guestId));
        assertEquals(403, kicked.getStatusCode().value());
        assertEquals(KickReason.INAPPROPRIATE_NAME, kicked.getKickReason());
        // Anyone else outside the room still gets the plain refusal.
        var outsider = assertThrows(ResponseStatusException.class, () -> service.getRoom(room.gameId(), "outsider"));
        assertFalse(outsider instanceof PlayerKickedException);
        assertFalse(assertThrows(ResponseStatusException.class, () -> service.getRoom(room.gameId(), null))
                instanceof PlayerKickedException);
    }

    @Test
    void aReasonIsOptional() {
        service.kickPlayer(room.gameId(), hostId, guestId, null);

        assertNull(assertThrows(PlayerKickedException.class, () -> service.getRoom(room.gameId(), guestId)).getKickReason());
        verify(messaging).convertAndSend("/topic/room/" + room.gameId() + "/kicked", new PlayerKickedEvent(guestId, null));
    }

    @Test
    void aKickedPlayerCanJoinAgain() {
        service.kickPlayer(room.gameId(), hostId, guestId, KickReason.OTHER);

        GameRoom rejoined = service.joinRoom(room.roomCode(), "Guest", guestId);

        assertEquals(2, rejoined.players().size());
        service.leaveRoom(room.gameId(), guestId);
        // Leaving after a rejoin is a plain leave, not a kick.
        assertFalse(assertThrows(ResponseStatusException.class, () -> service.getRoom(room.gameId(), guestId))
                instanceof PlayerKickedException);
    }

    @Test
    void onlyTheHostCanKickAndNeverThemselves() {
        service.joinRoom(room.roomCode(), "Third", "third-789");

        assertStatus(403, guestId, "third-789");
        assertStatus(403, "outsider", guestId);
        assertStatus(400, hostId, hostId);
        assertEquals(3, service.kickPlayer(room.gameId(), hostId, "outsider", null).players().size());
        // Someone who was never kicked is not told they were.
        assertFalse(assertThrows(ResponseStatusException.class, () -> service.getRoom(room.gameId(), "outsider"))
                instanceof PlayerKickedException);
    }

    @Test
    void theHostCanKickMidGame() {
        service.selectRobot(room.gameId(), hostId, 1);
        service.selectRobot(room.gameId(), guestId, 2);
        service.selectStart(room.gameId(), hostId, new Position(1, 1), room.mapId());
        service.selectStart(room.gameId(), guestId, new Position(0, 3), room.mapId());
        service.setMaxPlayers(room.gameId(), hostId, 2);
        assertEquals(RoomStatus.STARTED, service.startRoom(room.gameId(), hostId).status());

        GameRoom updated = service.kickPlayer(room.gameId(), hostId, guestId, KickReason.INACTIVE);

        assertEquals(RoomStatus.STARTED, updated.status());
        assertEquals(1, updated.players().size());
        assertEquals(KickReason.INACTIVE,
                assertThrows(PlayerKickedException.class, () -> service.getRoom(room.gameId(), guestId)).getKickReason());
    }

    @Test
    void closingTheRoomForgetsWhoWasKicked() {
        service.kickPlayer(room.gameId(), hostId, guestId, KickReason.NOT_READY);
        service.leaveRoom(room.gameId(), hostId);

        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> service.getRoom(room.gameId(), guestId)).getStatusCode().value());
    }

    private void assertStatus(int expected, String kicker, String target) {
        assertEquals(expected, assertThrows(ResponseStatusException.class,
                () -> service.kickPlayer(room.gameId(), kicker, target, KickReason.OTHER)).getStatusCode().value());
    }
}
