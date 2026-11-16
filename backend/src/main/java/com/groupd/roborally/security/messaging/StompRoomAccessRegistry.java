package com.groupd.roborally.security.messaging;

import com.groupd.roborally.room.messaging.RoomAccessRevoker;
import com.groupd.roborally.room.repository.RoomRepository;
import com.groupd.roborally.room.service.RoomCoordinator;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Tracks authorized subscriptions, including permanent revocation until a fresh
 * SUBSCRIBE.
 */
@Component
public class StompRoomAccessRegistry implements RoomAccessRevoker {
    public static final String PUBLIC_ROOMS_TOPIC = "/topic/public-rooms";
    public static final String KICKED_PLAYER_HEADER = "roomKickedPlayerId";
    private static final Set<String> TOPICS = Set.of("ready-status", "robot-names", "kicked", "state-update",
            "room-updated");
    private final Map<String, Connection> connections = new ConcurrentHashMap<>();
    private final RoomRepository rooms;
    private final RoomCoordinator coordinator;

    public StompRoomAccessRegistry(RoomRepository rooms, RoomCoordinator coordinator) {
        this.rooms = rooms;
        this.coordinator = coordinator;
    }

    public void connect(String sessionId, Jwt jwt) {
        if (sessionId == null || jwt.getSubject() == null || jwt.getSubject().isBlank())
            throw denied();
        requireValidToken(jwt);
        if (connections.putIfAbsent(sessionId, new Connection(jwt)) != null)
            throw denied();
    }

    public void disconnect(String sessionId) {
        if (sessionId != null)
            connections.remove(sessionId);
    }

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        disconnect(event.getSessionId());
    }

    public Jwt requireIdentity(String sessionId) {
        Connection connection = sessionId == null ? null : connections.get(sessionId);
        if (connection == null)
            throw denied();
        requireValidToken(connection.jwt);
        return connection.jwt;
    }

    public void authorizeSend(String sessionId, String destination) {
        Jwt jwt = requireIdentity(sessionId);
        UUID roomId = parseDestination(destination, "/app/game/", Set.of("player-ready", "heartbeat"));
        coordinator.execute(roomId, () -> requireMembership(roomId, jwt.getSubject()));
    }

    public void subscribe(String sessionId, String subscriptionId, String destination) {
        Jwt jwt = requireIdentity(sessionId);
        if (subscriptionId == null || subscriptionId.isBlank())
            throw denied();
        if (PUBLIC_ROOMS_TOPIC.equals(destination)) {
            // Every signed-in player may browse public rooms; the event carries no room
            // data.
            Connection connection = connections.get(sessionId);
            if (connection == null || connection.subscriptions.putIfAbsent(subscriptionId,
                    new Subscription(null, destination)) != null)
                throw denied();
            return;
        }
        UUID roomId = parseDestination(destination, "/topic/game/", TOPICS);
        coordinator.execute(roomId, () -> {
            requireMembership(roomId, jwt.getSubject());
            Connection connection = connections.get(sessionId);
            if (connection == null || connection.subscriptions.putIfAbsent(subscriptionId,
                    new Subscription(roomId, destination)) != null)
                throw denied();
        });
    }

    public void unsubscribe(String sessionId, String subscriptionId) {
        requireIdentity(sessionId);
        if (subscriptionId == null)
            throw denied();
        Connection connection = connections.get(sessionId);
        if (connection != null)
            connection.subscriptions.remove(subscriptionId);
    }

    /**
     * Check again at delivery: a subscription can outlive membership or JWT
     * validity.
     */
    public Message<?> authorizeOutbound(Message<?> message) {
        var stomp = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (stomp != null && stomp.getCommand() == StompCommand.ERROR)
            return message;
        if (SimpMessageHeaderAccessor.getMessageType(message.getHeaders()) != SimpMessageType.MESSAGE)
            return message;
        String sessionId = SimpMessageHeaderAccessor.getSessionId(message.getHeaders());
        String subscriptionId = SimpMessageHeaderAccessor.getSubscriptionId(message.getHeaders());
        Connection connection = sessionId == null ? null : connections.get(sessionId);
        Subscription subscription = connection == null || subscriptionId == null ? null
                : connection.subscriptions.get(subscriptionId);
        if (subscription == null)
            return null;
        if (subscription.roomId == null) {
            return connections.get(sessionId) == connection
                    && connection.subscriptions.get(subscriptionId) == subscription
                    && isValidToken(connection.jwt)
                    && subscription.destination.equals(SimpMessageHeaderAccessor.getDestination(message.getHeaders()))
                            ? message
                            : null;
        }
        return coordinator.execute(subscription.roomId, () -> {
            if (connections.get(sessionId) != connection || connection.subscriptions.get(subscriptionId) != subscription
                    || !isValidToken(connection.jwt)
                    || !subscription.destination.equals(SimpMessageHeaderAccessor.getDestination(message.getHeaders())))
                return null;
            if (subscription.revoked) {
                // The removed player still receives their one existing kicked notification.
                if (subscription.allowKickNotification && subscription.destination.endsWith("/kicked")
                        && connection.jwt.getSubject().equals(message.getHeaders().get(KICKED_PLAYER_HEADER))) {
                    subscription.allowKickNotification = false;
                    return message;
                }
                // When the host closes the room, every member hears about it exactly once.
                if (subscription.allowClosureNotice && subscription.destination.endsWith("/room-updated")) {
                    subscription.allowClosureNotice = false;
                    return message;
                }
                return null;
            }
            return isMember(subscription.roomId, connection.jwt.getSubject()) ? message : null;
        });
    }

    @Override
    public void revokePlayer(UUID roomId, String playerId, boolean allowKickNotification) {
        coordinator.execute(roomId, () -> connections.values().stream()
                .filter(connection -> connection.jwt.getSubject().equals(playerId))
                .forEach(connection -> revokeSubscriptions(connection, roomId, allowKickNotification)));
    }

    @Override
    public void revokeRoom(UUID roomId) {
        coordinator.execute(roomId, () -> connections.values().forEach(connection -> {
            revokeSubscriptions(connection, roomId, false);
            connection.subscriptions.values().stream()
                    .filter(subscription -> roomId.equals(subscription.roomId)
                            && subscription.destination.endsWith("/room-updated"))
                    .forEach(subscription -> subscription.allowClosureNotice = true);
        }));
    }

    private void revokeSubscriptions(Connection connection, UUID roomId, boolean allowKickNotification) {
        connection.subscriptions.values().stream().filter(subscription -> roomId.equals(subscription.roomId))
                .forEach(subscription -> {
                    if (!subscription.revoked || !allowKickNotification) {
                        subscription.allowKickNotification = allowKickNotification;
                    }
                    subscription.revoked = true;
                });
    }

    private void requireMembership(UUID roomId, String playerId) {
        if (!isMember(roomId, playerId))
            throw denied();
    }

    private boolean isMember(UUID roomId, String playerId) {
        var room = rooms.findById(roomId);
        return room != null && room.players().stream().anyMatch(player -> player.playerId().equals(playerId));
    }

    private static UUID parseDestination(String destination, String prefix, Set<String> suffixes) {
        if (destination == null || !destination.startsWith(prefix))
            throw denied();
        String[] segments = destination.substring(prefix.length()).split("/", -1);
        if (segments.length != 2 || !suffixes.contains(segments[1]))
            throw denied();
        try {
            UUID roomId = UUID.fromString(segments[0]);
            if (!roomId.toString().equals(segments[0]))
                throw denied();
            return roomId;
        } catch (IllegalArgumentException exception) {
            throw denied();
        }
    }

    private static void requireValidToken(Jwt jwt) {
        if (!isValidToken(jwt))
            throw denied();
    }

    private static boolean isValidToken(Jwt jwt) {
        Instant now = Instant.now();
        return jwt.getExpiresAt() != null && jwt.getExpiresAt().isAfter(now)
                && (jwt.getNotBefore() == null || !jwt.getNotBefore().isAfter(now));
    }

    private static AccessDeniedException denied() {
        return new AccessDeniedException("Room destination access denied");
    }

    private static final class Connection {
        private final Jwt jwt;
        private final Map<String, Subscription> subscriptions = new ConcurrentHashMap<>();

        private Connection(Jwt jwt) {
            this.jwt = jwt;
        }
    }

    private static final class Subscription {
        private final UUID roomId;
        private final String destination;
        // Guarded by the room coordinator.
        private boolean revoked;
        private boolean allowKickNotification;
        private boolean allowClosureNotice;

        private Subscription(UUID roomId, String destination) {
            this.roomId = roomId;
            this.destination = destination;
        }
    }
}
