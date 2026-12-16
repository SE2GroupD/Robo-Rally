package com.groupd.roborally.integration;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.util.MimeTypeUtils;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.springframework.web.socket.sockjs.client.SockJsClient;
import org.springframework.web.socket.sockjs.client.WebSocketTransport;
import tools.jackson.databind.JsonNode;

import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** STOMP over SockJS, exactly as the browser client connects. */
class WebSocketIntegrationTests extends IntegrationTestBase {

    private final List<StompSession> sessions = new ArrayList<>();
    private final List<WebSocketStompClient> clients = new ArrayList<>();
    private final List<org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler> schedulers = new ArrayList<>();

    @AfterEach
    void disconnect() {
        sessions.forEach(session -> {
            if (session.isConnected()) {
                try {
                    session.disconnect();
                } catch (MessageDeliveryException ignored) {
                    // An authorization failure can close the SockJS transport between
                    // the connection check and teardown. The session is already clean.
                }
            }
        });
        clients.forEach(WebSocketStompClient::stop);
        schedulers.forEach(org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler::shutdown);
    }

    @Test
    void connectionWithoutATokenIsRefused() {
        assertThatThrownBy(() -> connect(null)).isInstanceOf(ExecutionException.class);
    }

    @Test
    void connectionWithAForgedTokenIsRefused() {
        assertThatThrownBy(() -> connect(TestAuthServer.forgedTokenFor("host-player"))).isInstanceOf(ExecutionException.class);
    }

    @Test
    void readyStatusIsBroadcastWithTheAuthenticatedPlayerId() throws Exception {
        String hostToken = TestAuthServer.tokenFor("ws-host");
        String guestToken = TestAuthServer.tokenFor("ws-guest");
        String gameId = startedTwoPlayerGame(hostToken, guestToken);

        StompSession host = connect(hostToken);
        StompSession guest = connect(guestToken);

        BlockingQueue<JsonNode> received = new LinkedBlockingQueue<>();
        guest.subscribe("/topic/game/" + gameId + "/ready-status", new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return byte[].class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                received.add(JSON.readTree(new String((byte[]) payload, StandardCharsets.UTF_8)));
            }
        });

        // The client claims to be someone else; the server must use the token's identity.
        byte[] spoofed = JSON.writeValueAsBytes(Map.of("playerId", "ws-guest", "isReady", true));
        JsonNode event = null;
        // Retry until the guest's SUBSCRIBE has reached the broker.
        for (int attempt = 0; attempt < 20 && event == null; attempt++) {
            StompHeaders headers = new StompHeaders();
            headers.setDestination("/app/game/" + gameId + "/player-ready");
            headers.setContentType(MimeTypeUtils.APPLICATION_JSON);
            host.send(headers, spoofed);
            event = received.poll(250, TimeUnit.MILLISECONDS);
        }

        assertThat(event).as("ready-status broadcast").isNotNull();
        assertThat(event.get("playerId").asString()).isEqualTo("ws-host");
        // The frontend reads `event.isReady`, so the field name is part of the contract.
        assertThat(event.get("isReady").asBoolean()).isTrue();
    }


    @Test
    void outsidersAndWildcardSubscriptionsAreRejectedAndBrokerSendsAreDenied() throws Exception {
        String hostToken = TestAuthServer.tokenFor("secure-host");
        String gameId = startedTwoPlayerGame(hostToken, TestAuthServer.tokenFor("secure-guest"));
        var errors = new LinkedBlockingQueue<String>();
        var outsider = connect(TestAuthServer.tokenFor("outsider"), errors);
        outsider.subscribe("/topic/game/" + gameId + "/state-update", frameHandler(new LinkedBlockingQueue<>()));
        assertThat(errors.poll(5, TimeUnit.SECONDS)).as("unauthorized subscription error").isNotNull();

        var wildcardErrors = new LinkedBlockingQueue<String>();
        var host = connect(hostToken, wildcardErrors);
        host.subscribe("/topic/game/**", frameHandler(new LinkedBlockingQueue<>()));
        assertThat(wildcardErrors.poll(5, TimeUnit.SECONDS)).as("wildcard subscription error").isNotNull();

        var sendErrors = new LinkedBlockingQueue<String>();
        var sender = connect(hostToken, sendErrors);
        sender.send("/topic/game/" + gameId + "/ready-status", new byte[0]);
        assertThat(sendErrors.poll(5, TimeUnit.SECONDS)).as("direct broker SEND error").isNotNull();
    }

    @Test
    void kickedSubscriberGetsTerminalNoticeButNoFurtherStateUpdates() throws Exception {
        String hostToken = TestAuthServer.tokenFor("kick-ws-host");
        String guestToken = TestAuthServer.tokenFor("kick-ws-guest");
        String gameId = startedTwoPlayerGame(hostToken, guestToken);
        var guest = connect(guestToken);
        var kicked = new LinkedBlockingQueue<JsonNode>();
        var states = new LinkedBlockingQueue<JsonNode>();
        subscribeAndAwait(guest, "/topic/game/" + gameId + "/kicked", kicked);
        subscribeAndAwait(guest, "/topic/game/" + gameId + "/state-update", states);
        awaitStateSubscription(gameId, hostToken, states);
        states.clear();
        assertThat(post("/api/games/" + gameId + "/kick", hostToken, Map.of("playerId", "kick-ws-guest")).status()).isEqualTo(200);
        JsonNode notice = kicked.poll(5, TimeUnit.SECONDS);
        assertThat(notice).isNotNull();
        assertThat(notice.get("playerId").asString()).isEqualTo("kick-ws-guest");
        assertThat(states.poll(300, TimeUnit.MILLISECONDS)).as("revoked game-state subscription").isNull();
        assertThat(get("/api/game/" + gameId + "/snapshot", guestToken).status()).isEqualTo(403);
    }

    @Test
    void reconnectSnapshotAndLiveUpdatesHaveCompatibleRevisionsWithoutPrivateHandLeakage() throws Exception {
        String hostToken = TestAuthServer.tokenFor("recovery-host");
        String guestToken = TestAuthServer.tokenFor("recovery-guest");
        String gameId = startedTwoPlayerGame(hostToken, guestToken);
        var states = new LinkedBlockingQueue<JsonNode>();
        var guest = connect(guestToken);
        subscribeAndAwait(guest, "/topic/game/" + gameId + "/state-update", states);
        JsonNode event = awaitStateSubscription(gameId, hostToken, states);
        assertThat(event.has("hand")).isFalse();
        assertThat(event.has("cards")).isFalse();
        assertThat(event.has("lockedRegisters")).isFalse();
        JsonNode initial = get("/api/game/" + gameId + "/snapshot", guestToken).json();
        assertThat(initial.get("hand").get("playerId").asString()).isEqualTo("recovery-guest");
        assertThat(initial.get("state").get("revision").asLong()).isGreaterThanOrEqualTo(event.get("revision").asLong());
        guest.disconnect();
        var reconnected = connect(guestToken);
        subscribeAndAwait(reconnected, "/topic/game/" + gameId + "/state-update", new LinkedBlockingQueue<>());
        JsonNode recovered = get("/api/game/" + gameId + "/snapshot", guestToken).json();
        assertThat(recovered).isEqualTo(initial);
        assertThat(get("/api/game/" + gameId + "/snapshot", TestAuthServer.tokenFor("not-in-room")).status()).isEqualTo(403);
    }

    @Test
    void leavingAndRejoiningRequiresFreshSubscriptionWithoutBlockingTheConnection() throws Exception {
        String hostToken = TestAuthServer.tokenFor("rejoin-host");
        String guestToken = TestAuthServer.tokenFor("rejoin-guest");
        JsonNode room = post("/api/games", hostToken, Map.of("playerName", "Host", "maxPlayers", 2)).json();
        String gameId = room.get("gameId").asString();
        var join = Map.of("roomCode", room.get("roomCode").asString(), "playerName", "Guest");
        assertThat(post("/api/games/join", guestToken, join).status()).isEqualTo(200);
        var guest = connect(guestToken);
        var oldMessages = new LinkedBlockingQueue<JsonNode>();
        String destination = "/topic/game/" + gameId + "/robot-names";
        subscribeAndAwait(guest, destination, oldMessages);
        assertThat(post("/api/games/" + gameId + "/leave", guestToken, null).status()).isEqualTo(204);
        assertThat(post("/api/games/join", guestToken, join).status()).isEqualTo(200);
        var newMessages = new LinkedBlockingQueue<JsonNode>();
        subscribeAndAwait(guest, destination, newMessages);
        assertThat(put("/api/games/" + gameId + "/robot-name", hostToken, Map.of("robotName", "FreshBot")).status()).isEqualTo(200);
        assertThat(newMessages.poll(5, TimeUnit.SECONDS)).as("fresh subscription on same connection").isNotNull();
        assertThat(oldMessages.poll(300, TimeUnit.MILLISECONDS)).as("old subscription stays revoked").isNull();
    }

    @Test
    void guestReceivesRoomUpdateAndRefreshesTheHostConfirmedAssignments() throws Exception {
        String hostToken = TestAuthServer.tokenFor("auto-host");
        String guestToken = TestAuthServer.tokenFor("auto-guest");
        JsonNode lobby = post("/api/games", hostToken, Map.of("playerName", "Host", "maxPlayers", 2)).json();
        String gameId = lobby.get("gameId").asString();
        assertThat(post("/api/games/join", guestToken, Map.of("roomCode", lobby.get("roomCode").asString(),
                "playerName", "Guest")).status()).isEqualTo(200);
        var updates = new LinkedBlockingQueue<JsonNode>();
        subscribeAndAwait(connect(guestToken), "/topic/game/" + gameId + "/room-updated", updates);

        String path = "/api/games/" + gameId;
        Response started = post(path + "/start", hostToken, Map.of("autoAssignMissing", true));
        assertThat(started.status()).isEqualTo(200);
        JsonNode notification = updates.poll(5, TimeUnit.SECONDS);
        assertThat(notification).as("room-updated broadcast after automatic assignment").isNotNull();
        assertThat(notification.get("gameId").asString()).isEqualTo(gameId);
        JsonNode refreshed = get(path, guestToken).json();
        assertThat(refreshed.get("status").asString()).isEqualTo("STARTED");
        assertThat(refreshed.get("playerId").asString()).isEqualTo("auto-guest");
        assertThat(refreshed.get("players")).isEqualTo(started.json().get("players"));
    }

    private JsonNode awaitStateSubscription(String gameId, String hostToken, BlockingQueue<JsonNode> states) throws Exception {
        var sender = connect(hostToken);
        for (int attempt = 0; attempt < 20; attempt++) {
            StompHeaders headers = new StompHeaders();
            headers.setDestination("/app/game/" + gameId + "/player-ready");
            headers.setContentType(MimeTypeUtils.APPLICATION_JSON);
            sender.send(headers, JSON.writeValueAsBytes(Map.of("isReady", true)));
            JsonNode event = states.poll(250, TimeUnit.MILLISECONDS);
            if (event != null) return event;
        }
        throw new AssertionError("No state update received after subscription");
    }

    private void subscribeAndAwait(StompSession session, String destination, BlockingQueue<JsonNode> received) throws Exception {
        var headers = new StompHeaders();
        headers.setDestination(destination);
        headers.setReceipt(java.util.UUID.randomUUID().toString());
        var confirmed = new java.util.concurrent.CompletableFuture<Void>();
        var subscription = session.subscribe(headers, frameHandler(received));
        subscription.addReceiptTask(() -> confirmed.complete(null));
        subscription.addReceiptLostTask(() -> confirmed.completeExceptionally(new AssertionError("Subscription receipt missing")));
        confirmed.get(5, TimeUnit.SECONDS);
    }

    private StompFrameHandler frameHandler(BlockingQueue<JsonNode> received) {
        return new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) { return byte[].class; }
            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                received.add(JSON.readTree(new String((byte[]) payload, StandardCharsets.UTF_8)));
            }
        };
    }

    private String startedTwoPlayerGame(String hostToken, String guestToken) {
        JsonNode room = post("/api/games", hostToken, Map.of("playerName", "Host", "maxPlayers", 2)).json();
        String gameId = room.get("gameId").asString();
        String mapId = room.get("mapId").asString();
        post("/api/games/join", guestToken, Map.of("roomCode", room.get("roomCode").asString(), "playerName", "Guest"));

        post("/api/games/" + gameId + "/robot", hostToken, Map.of("avatarId", 1));
        post("/api/games/" + gameId + "/robot", guestToken, Map.of("avatarId", 2));
        JsonNode spawns = room.get("startBoardConfig");
        for (int i = 0; i < 2; i++) {
            JsonNode tile = spawns.get(i);
            post("/api/games/" + gameId + "/start-tile", i == 0 ? hostToken : guestToken,
                    Map.of("position", Map.of("x", tile.get("x").asInt(), "y", tile.get("y").asInt()), "mapId", mapId));
        }
        assertThat(post("/api/games/" + gameId + "/start", hostToken, null).status()).isEqualTo(200);
        // The game session is created on the first game request.
        assertThat(get("/api/game/" + gameId + "/state", hostToken).status()).isEqualTo(200);
        return gameId;
    }

    private StompSession connect(String token) throws Exception {
        return connect(token, new LinkedBlockingQueue<>());
    }

    private StompSession connect(String token, BlockingQueue<String> errors) throws Exception {
        var container = jakarta.websocket.ContainerProvider.getWebSocketContainer();
        container.setDefaultMaxTextMessageBufferSize(1024 * 1024);
        var client = new WebSocketStompClient(new SockJsClient(List.of(new WebSocketTransport(new StandardWebSocketClient(container)))));
        client.setInboundMessageSizeLimit(1024 * 1024);
        var scheduler = new org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler();
        scheduler.initialize();
        schedulers.add(scheduler);
        client.setTaskScheduler(scheduler);
        clients.add(client);
        StompHeaders connectHeaders = new StompHeaders();
        if (token != null) {
            connectHeaders.add("Authorization", "Bearer " + token);
        }
        StompSession session = client
                .connectAsync("http://localhost:" + port + "/api/ws-roborally", new WebSocketHttpHeaders(), connectHeaders,
                        new StompSessionHandlerAdapter() {
                            @Override
                            public Type getPayloadType(StompHeaders headers) { return byte[].class; }
                            @Override
                            public void handleTransportError(StompSession session, Throwable exception) {
                                errors.add("Transport error: " + exception.getMessage());
                            }
                            @Override
                            public void handleFrame(StompHeaders headers, Object payload) {
                                errors.add(headers.getFirst("message") == null ? "STOMP ERROR" : headers.getFirst("message"));
                            }
                        })
                .get(5, TimeUnit.SECONDS);
        sessions.add(session);
        return session;
    }
}
