package com.groupd.roborally.integration;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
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

    @AfterEach
    void disconnect() {
        sessions.forEach(session -> {
            if (session.isConnected()) session.disconnect();
        });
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
        var client = new WebSocketStompClient(new SockJsClient(List.of(new WebSocketTransport(new StandardWebSocketClient()))));
        StompHeaders connectHeaders = new StompHeaders();
        if (token != null) {
            connectHeaders.add("Authorization", "Bearer " + token);
        }
        StompSession session = client
                .connectAsync("http://localhost:" + port + "/api/ws-roborally", new WebSocketHttpHeaders(), connectHeaders,
                        new StompSessionHandlerAdapter() {
                        })
                .get(5, TimeUnit.SECONDS);
        sessions.add(session);
        return session;
    }
}
