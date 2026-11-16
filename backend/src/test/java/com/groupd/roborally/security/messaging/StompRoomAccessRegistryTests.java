package com.groupd.roborally.security.messaging;

import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.repository.InMemoryRoomRepository;
import com.groupd.roborally.room.service.RoomCoordinator;
import com.groupd.roborally.security.JwtMockFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StompRoomAccessRegistryTests {
    private final UUID roomId = UUID.randomUUID();
    private final InMemoryRoomRepository rooms = new InMemoryRoomRepository();
    private final StompRoomAccessRegistry access = new StompRoomAccessRegistry(rooms, new RoomCoordinator());
    private final GameRoom room = new GameRoom(roomId, "ABCDEF", "host",
            List.of(new RoomPlayer("host", "Host", 1), new RoomPlayer("guest", "Guest", 2)), RoomStatus.STARTED);
    private final String topic = "/topic/game/" + roomId + "/state-update";

    @BeforeEach
    void connect() {
        rooms.save(room);
        access.connect("host-session", JwtMockFactory.createJwt("host"));
        access.connect("guest-session", JwtMockFactory.createJwt("guest"));
        access.connect("outsider-session", JwtMockFactory.createJwt("outsider"));
    }

    @Test
    void onlyMembersCanSubscribeToExplicitPublicTopicsAndSendReadyCommands() {
        access.subscribe("host-session", "state", topic);
        access.authorizeSend("host-session", "/app/game/" + roomId + "/player-ready");
        assertThrows(AccessDeniedException.class, () -> access.subscribe("outsider-session", "state", topic));
        assertThrows(AccessDeniedException.class, () -> access.authorizeSend("outsider-session", "/app/game/" + roomId + "/player-ready"));
        for (String destination : List.of("/topic/**", topic + "/extra", "/topic/game/" + roomId + "/hand", "/user/queue/hand", "/app/game/" + roomId + "/player-ready")) {
            assertThrows(AccessDeniedException.class, () -> access.subscribe("host-session", "bad", destination));
        }
        for (String destination : List.of(topic, "/app/game/" + roomId + "/unknown", "/app/game/*/player-ready")) {
            assertThrows(AccessDeniedException.class, () -> access.authorizeSend("host-session", destination));
        }
        assertThrows(AccessDeniedException.class, () -> access.subscribe("missing", "state", topic));
        assertThrows(AccessDeniedException.class, () -> access.subscribe("host-session", "state", topic));
    }

    @Test
    void roomUpdatedTopicIsOnlyForMembers() {
        String roomUpdated = "/topic/game/" + roomId + "/room-updated";
        access.subscribe("guest-session", "room", roomUpdated);
        var message = message("guest-session", "room", roomUpdated, null);
        assertSame(message, access.authorizeOutbound(message));
        assertThrows(AccessDeniedException.class, () -> access.subscribe("outsider-session", "room", roomUpdated));
    }

    @Test
    void membersHearOfRoomClosureOnceThroughRoomUpdatedOnly() {
        String roomUpdated = "/topic/game/" + roomId + "/room-updated";
        access.subscribe("guest-session", "room", roomUpdated);
        access.subscribe("guest-session", "state", topic);
        access.revokeRoom(roomId);
        assertNull(access.authorizeOutbound(message("guest-session", "state", topic, null)));
        var closure = message("guest-session", "room", roomUpdated, null);
        assertSame(closure, access.authorizeOutbound(closure));
        assertNull(access.authorizeOutbound(closure));
    }

    @Test
    void anySignedInPlayerMayWatchThePublicRoomListButNothingElseOutsideARoom() {
        access.subscribe("outsider-session", "list", StompRoomAccessRegistry.PUBLIC_ROOMS_TOPIC);
        var update = message("outsider-session", "list", StompRoomAccessRegistry.PUBLIC_ROOMS_TOPIC, null);
        assertSame(update, access.authorizeOutbound(update));
        // Closing a room must not cut anyone off from the list.
        access.revokeRoom(roomId);
        access.revokePlayer(roomId, "outsider", false);
        assertSame(update, access.authorizeOutbound(update));
        assertThrows(AccessDeniedException.class, () -> access.subscribe("missing", "list", StompRoomAccessRegistry.PUBLIC_ROOMS_TOPIC));
        assertThrows(AccessDeniedException.class, () -> access.subscribe("outsider-session", "list", StompRoomAccessRegistry.PUBLIC_ROOMS_TOPIC));
        assertThrows(AccessDeniedException.class, () -> access.subscribe("outsider-session", "other", "/topic/public-rooms/extra"));
        access.unsubscribe("outsider-session", "list");
        assertNull(access.authorizeOutbound(update));
    }

    @Test
    void revocationSurvivesRejoiningUntilAFreshSubscription() {
        access.subscribe("guest-session", "old", topic);
        var message = message("guest-session", "old", topic, null);
        assertSame(message, access.authorizeOutbound(message));
        access.revokePlayer(roomId, "guest", false);
        // Even if the same player is a member again, the old subscription stays revoked.
        rooms.save(room);
        assertNull(access.authorizeOutbound(message));
        access.subscribe("guest-session", "new", topic);
        var fresh = message("guest-session", "new", topic, null);
        assertSame(fresh, access.authorizeOutbound(fresh));
        access.unsubscribe("guest-session", "new");
        assertNull(access.authorizeOutbound(fresh));
    }

    @Test
    void removedPlayerMayReceiveOnlyTheirOwnSingleTerminalKickNotification() {
        String kicked = "/topic/game/" + roomId + "/kicked";
        access.subscribe("guest-session", "kick", kicked);
        access.subscribe("guest-session", "state", topic);
        access.revokePlayer(roomId, "guest", true);
        assertNull(access.authorizeOutbound(message("guest-session", "state", topic, null)));
        assertNull(access.authorizeOutbound(message("guest-session", "kick", kicked, "host")));
        var ownKick = message("guest-session", "kick", kicked, "guest");
        assertSame(ownKick, access.authorizeOutbound(ownKick));
        assertNull(access.authorizeOutbound(ownKick));
    }

    @Test
    void roomClosureAndDisconnectStopDelivery() {
        access.subscribe("host-session", "state", topic);
        var message = message("host-session", "state", topic, null);
        access.revokeRoom(roomId);
        assertNull(access.authorizeOutbound(message));
        access.disconnect("host-session");
        assertThrows(AccessDeniedException.class, () -> access.requireIdentity("host-session"));
        assertNull(access.authorizeOutbound(message));
    }

    @Test
    void rechecksMembershipAndTokenExpiryAtDelivery() {
        access.subscribe("guest-session", "state", topic);
        rooms.remove(room.roomCode());
        assertNull(access.authorizeOutbound(message("guest-session", "state", topic, null)));
        rooms.save(room);
        Jwt jwt = mock(Jwt.class);
        when(jwt.getSubject()).thenReturn("guest");
        when(jwt.getExpiresAt()).thenReturn(Instant.now().plusSeconds(60));
        access.connect("expiring", jwt);
        access.subscribe("expiring", "state", topic);
        when(jwt.getExpiresAt()).thenReturn(Instant.now().minusSeconds(1));
        assertThrows(AccessDeniedException.class, () -> access.authorizeSend("expiring", "/app/game/" + roomId + "/player-ready"));
        assertNull(access.authorizeOutbound(message("expiring", "state", topic, null)));
    }

    private Message<byte[]> message(String session, String subscription, String destination, String kickedPlayer) {
        var headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headers.setSessionId(session);
        headers.setSubscriptionId(subscription);
        headers.setDestination(destination);
        if (kickedPlayer != null) headers.setHeader(StompRoomAccessRegistry.KICKED_PLAYER_HEADER, kickedPlayer);
        return MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
    }
}
