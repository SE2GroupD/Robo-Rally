package com.groupd.roborally.integration;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.jdbc.SqlConfig;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Two authenticated players drive a full match setup and a programming round
 * through the public HTTP API, the same calls the frontend makes.
 */
class GameFlowIntegrationTests extends IntegrationTestBase {

    private final String host = TestAuthServer.tokenFor("host-player");
    private final String guest = TestAuthServer.tokenFor("guest-player");

    @Test
    void mapJsonConfigurationIsActiveInTheRunningApplication() {
        Response response = get("/api/maps", host);
        assertThat(response.status()).isEqualTo(200);
        JsonNode start = response.json().get(0).get("boards").get(0);
        assertThat(start.get("kind").asString()).isEqualTo("start");
        JsonNode tile = start.get("tiles").get(0);
        assertThat(tile.has("hasPit")).isTrue();
        assertThat(tile.has("isSpawnPoint")).isTrue();
        assertThat(tile.has("occupyingPlayerId")).isFalse();
    }

    @Test
    void verifyTwoPlayersSetUpAMatchAndPlayARound() {
        // --- Lobby: create and join by room code ---
        Response created = post("/api/games", host, Map.of("playerName", "Host", "maxPlayers", 2));
        assertThat(created.status()).isEqualTo(201);
        JsonNode room = created.json();
        String gameId = room.get("gameId").asString();
        String roomCode = room.get("roomCode").asString();
        String mapId = room.get("mapId").asString();
        assertThat(room.get("status").asString()).isEqualTo("WAITING");
        assertThat(roomCode).matches("[A-HJ-NP-Z2-9]{6}");

        Response joined = post("/api/games/join", guest, Map.of("roomCode", roomCode.toLowerCase(), "playerName", "Guest"));
        assertThat(joined.status()).isEqualTo(200);
        assertThat(joined.json().get("players")).hasSize(2);

        // Starting before everyone picked a robot and start tile is refused.
        assertThat(post("/api/games/" + gameId + "/start", host, null).status()).isEqualTo(409);

        // --- Setup: robots and start tiles, with conflict checks ---
        assertThat(post("/api/games/" + gameId + "/robot", host, Map.of("avatarId", 1)).status()).isEqualTo(200);
        assertThat(post("/api/games/" + gameId + "/robot", guest, Map.of("avatarId", 1)).status()).isEqualTo(409);
        assertThat(post("/api/games/" + gameId + "/robot", guest, Map.of("avatarId", 2)).status()).isEqualTo(200);

        List<JsonNode> spawns = new ArrayList<>();
        room.get("startBoardConfig").forEach(spawns::add);
        assertThat(spawns.size()).isGreaterThanOrEqualTo(2);
        Map<String, Object> firstSpawn = startTile(spawns.get(0), mapId);
        Map<String, Object> secondSpawn = startTile(spawns.get(1), mapId);

        assertThat(post("/api/games/" + gameId + "/start-tile", host, firstSpawn).status()).isEqualTo(200);
        assertThat(post("/api/games/" + gameId + "/start-tile", guest, firstSpawn).status()).isEqualTo(409);
        assertThat(post("/api/games/" + gameId + "/start-tile", guest, secondSpawn).status()).isEqualTo(200);

        // --- Start: only the host may start ---
        assertThat(post("/api/games/" + gameId + "/start", guest, null).status()).isEqualTo(403);
        Response started = post("/api/games/" + gameId + "/start", host, null);
        assertThat(started.status()).isEqualTo(200);
        assertThat(started.json().get("status").asString()).isEqualTo("STARTED");

        // Late joiners are turned away once the match is running.
        String late = TestAuthServer.tokenFor("late-player");
        assertThat(post("/api/games/join", late, Map.of("roomCode", roomCode, "playerName", "Late")).status()).isEqualTo(409);

        // --- Round 1: both robots are on their chosen start tiles ---
        JsonNode state = get("/api/game/" + gameId + "/state", host).json();
        assertThat(state.get("round").asInt()).isEqualTo(1);
        assertThat(state.get("lastResolution").isNull()).isTrue();
        assertThat(robot(state, "host-player").get("x").asInt()).isEqualTo(spawns.get(0).get("x").asInt());
        assertThat(robot(state, "guest-player").get("x").asInt()).isEqualTo(spawns.get(1).get("x").asInt());

        // --- Programming: each player is dealt 9 cards ---
        List<String> hostHand = hand(gameId, host);
        List<String> guestHand = hand(gameId, guest);
        assertThat(hostHand).hasSize(9);
        assertThat(guestHand).hasSize(9);
        // Re-fetching returns the same hand rather than drawing new cards.
        assertThat(hand(gameId, host)).isEqualTo(hostHand);

        // Invalid programs are rejected without locking the player in.
        assertThat(post("/api/game/" + gameId + "/registers", host, registers(hostHand.subList(0, 4))).status()).isEqualTo(400);
        assertThat(post("/api/game/" + gameId + "/registers", host, registers(cardsNotInHand(hostHand))).status()).isEqualTo(400);

        assertThat(post("/api/game/" + gameId + "/registers", host, registers(createProgram(hostHand))).status()).isEqualTo(200);
        assertThat(post("/api/game/" + gameId + "/registers", host, registers(createProgram(hostHand))).status()).isEqualTo(409);

        JsonNode waiting = get("/api/game/" + gameId + "/state", guest).json();
        assertThat(waiting.get("round").asInt()).isEqualTo(1);
        assertThat(waiting.get("lockedInPlayerIds").toString()).contains("host-player").doesNotContain("guest-player");

        // --- Resolution: the last lock-in resolves the round automatically ---
        assertThat(post("/api/game/" + gameId + "/registers", guest, registers(createProgram(guestHand))).status()).isEqualTo(200);

        answerRebootChoices(gameId, Map.of("host-player", host, "guest-player", guest));
        JsonNode resolved = get("/api/game/" + gameId + "/state", host).json();
        JsonNode replay = resolved.get("lastResolution");
        assertThat(resolved.get("round").asInt()).isEqualTo(2);
        assertThat(resolved.get("lockedInPlayerIds")).isEmpty();
        assertThat(replay.get("round").asInt()).isEqualTo(1);
        assertThat(replay.get("startingRobots")).hasSize(2);
        assertThat(replay.get("steps")).isNotEmpty();
        assertThat(replay.get("steps").get(0).get("registerNumber").asInt()).isEqualTo(1);

        // Round 2's hand stays undealt until the player's client has finished showing the activation.
        assertThat(hand(gameId, host)).isEmpty();
        assertThat(post("/api/game/" + gameId + "/activation/2/finished", host, null).status()).isEqualTo(204);
        assertThat(hand(gameId, host)).hasSize(9);
    }

    @Test
    @Sql(scripts = "/db/schema-finished-public-rooms.sql",
            config = @SqlConfig(dataSource = "gameDataSource", transactionManager = "gameTransactionManager"))
    void verifyPublicRoomIsListedAndJoinable() {
        Response created = post("/api/games", host, Map.of("playerName", "Host"));
        assertThat(created.status()).isEqualTo(201);
        String gameId = created.json().get("gameId").asString();
        assertThat(put("/api/games/" + gameId + "/visibility", host, Map.of("publicRoom", true)).status()).isEqualTo(200);

        Response listed = get("/api/games/public", guest);
        assertThat(listed.status()).isEqualTo(200);
        assertThat(listed.body()).contains("Host's battle room").contains(gameId);

        Response joined = post("/api/games/public/" + gameId + "/join", guest, Map.of("playerName", "Guest"));
        assertThat(joined.status()).isEqualTo(200);
        assertThat(joined.json().get("publicRoom").asBoolean()).isTrue();
        assertThat(joined.json().get("players")).hasSize(2);

        // Hiding the room removes it from the lobby list.
        assertThat(put("/api/games/" + gameId + "/visibility", host, Map.of("publicRoom", false)).status()).isEqualTo(200);
        assertThat(get("/api/games/public", guest).body()).doesNotContain(gameId);
    }

    @Test
    void verifyHostLeavingClosesTheRoomForEveryone() {
        JsonNode room = post("/api/games", host, Map.of("playerName", "Host")).json();
        String gameId = room.get("gameId").asString();
        post("/api/games/join", guest, Map.of("roomCode", room.get("roomCode").asString(), "playerName", "Guest"));

        assertThat(post("/api/games/" + gameId + "/leave", host, null).status()).isEqualTo(204);

        assertThat(get("/api/games/" + gameId, guest).status()).isEqualTo(404);
    }

    @Test
    void verifySoloTrainingRoomStartsImmediatelyAndRejectsJoiners() {
        JsonNode room = post("/api/games", host, Map.of("playerName", "Trainee", "training", true)).json();
        String gameId = room.get("gameId").asString();

        assertThat(post("/api/games/join", guest, Map.of("roomCode", room.get("roomCode").asString(), "playerName", "Guest")).status())
                .isEqualTo(409);

        Response started = post("/api/games/" + gameId + "/start", host, null);
        assertThat(started.status()).isEqualTo(200);
        // Training auto-assigns a robot and start tile.
        assertThat(started.json().get("players").get(0).get("avatarId").asInt()).isEqualTo(1);

        List<String> hand = hand(gameId, host);
        assertThat(post("/api/game/" + gameId + "/registers", host, registers(createProgram(hand))).status()).isEqualTo(200);
        answerRebootChoices(gameId, Map.of());
        assertThat(get("/api/game/" + gameId + "/state", host).json().get("round").asInt()).isEqualTo(2);
    }

    @Test
    void verifyGameEndpointsRefuseARoomThatHasNotStarted() {
        String gameId = post("/api/games", host, Map.of("playerName", "Host")).json().get("gameId").asString();

        assertThat(get("/api/game/" + gameId + "/hand", host).status()).isEqualTo(409);
    }

    private static Map<String, Object> startTile(JsonNode tile, String mapId) {
        return Map.of("position", Map.of("x", tile.get("x").asInt(), "y", tile.get("y").asInt()), "mapId", mapId);
    }

    @Test
    void confirmedStartSharesFinalSelectionsAndPlacesEachRobotOnItsAssignedTile() {
        JsonNode lobby = post("/api/games", host, Map.of("playerName", "Host", "maxPlayers", 2)).json();
        String gameId = lobby.get("gameId").asString();
        String room = "/api/games/" + gameId;
        String start = room + "/start";
        assertThat(post("/api/games/join", guest, Map.of("roomCode", lobby.get("roomCode").asString(),
                "playerName", "Guest")).status()).isEqualTo(200);
        assertThat(post(room + "/robot", host, Map.of("avatarId", 5)).status()).isEqualTo(200);
        var tile = lobby.get("startBoardConfig").get(0);
        assertThat(post(room + "/start-tile", guest, startTile(tile, lobby.get("mapId").asString())).status())
                .isEqualTo(200);

        var confirmed = Map.of("autoAssignMissing", true);
        assertThat(post(start, null, confirmed).status()).isEqualTo(401);
        assertThat(post(start, guest, confirmed).status()).isEqualTo(403);
        assertThat(post(start, host, null).json().get("code").asString()).isEqualTo("INCOMPLETE_SELECTIONS");
        Response started = post(start, host, confirmed);
        assertThat(started.status()).isEqualTo(200);
        assertThat(started.json().get("status").asString()).isEqualTo("STARTED");
        JsonNode players = started.json().get("players");
        assertThat(players).hasSize(2);
        assertThat(players.get(0).get("avatarId").asInt()).isEqualTo(5);
        assertThat(players.get(1).get("avatarId").asInt()).isBetween(1, 6).isNotEqualTo(5);
        assertThat(players.get(1).get("startPosition").get("x")).isEqualTo(tile.get("x"));
        assertThat(players.get(1).get("startPosition").get("y")).isEqualTo(tile.get("y"));
        assertThat(players.get(0).get("startPosition")).isNotEqualTo(players.get(1).get("startPosition"));
        assertThat(get(room, guest).json().get("players")).isEqualTo(players);
        assertThat(post(start, host, confirmed).json().get("players")).isEqualTo(players);

        JsonNode guestState = get("/api/game/" + gameId + "/state", guest).json();
        for (JsonNode player : players) {
            JsonNode robot = robot(guestState, player.get("playerId").asString());
            assertThat(robot.get("x")).isEqualTo(player.get("startPosition").get("x"));
            assertThat(robot.get("y")).isEqualTo(player.get("startPosition").get("y"));
        }
    }

    @Test
    @Sql(scripts = "/db/schema-profile.sql",
            config = @SqlConfig(dataSource = "gameDataSource", transactionManager = "gameTransactionManager"))
    void confirmedStartBelowTheLimitPreservesTheReservedFavouriteAndFillsTheGuestSelections() {
        String favouriteHost = TestAuthServer.tokenFor("favourite-host");
        String favouriteGuest = TestAuthServer.tokenFor("favourite-guest");
        var favourite = Map.of("favouriteRobot", 4);
        assertThat(put("/api/profile", favouriteHost, favourite).status()).isEqualTo(200);
        assertThat(put("/api/profile", favouriteGuest, favourite).status()).isEqualTo(200);

        Response created = post("/api/games", favouriteHost, Map.of("playerName", "Host", "maxPlayers", 4));
        assertThat(created.status()).isEqualTo(201);
        JsonNode lobby = created.json();
        assertThat(lobby.get("players").get(0).get("avatarId").asInt()).isEqualTo(4);
        Response joined = post("/api/games/join", favouriteGuest, Map.of(
                "roomCode", lobby.get("roomCode").asString(), "playerName", "Guest"));
        assertThat(joined.status()).isEqualTo(200);
        assertThat(joined.json().get("players").get(1).get("avatarId").isNull()).isTrue();

        String room = "/api/games/" + lobby.get("gameId").asString();
        Response unconfirmed = post(room + "/start", favouriteHost, null);
        assertThat(unconfirmed.status()).isEqualTo(409);
        assertThat(unconfirmed.json().get("code").asString()).isEqualTo("INCOMPLETE_SELECTIONS");
        assertThat(get(room, favouriteGuest).json().get("players")).isEqualTo(joined.json().get("players"));

        Response started = post(room + "/start", favouriteHost, Map.of("autoAssignMissing", true));
        assertThat(started.status()).isEqualTo(200);
        assertThat(started.json().get("status").asString()).isEqualTo("STARTED");
        assertThat(started.json().get("maxPlayers").asInt()).isEqualTo(4);
        JsonNode players = started.json().get("players");
        assertThat(players).hasSize(2);
        assertThat(players.get(0).get("avatarId").asInt()).isEqualTo(4);
        assertThat(players.get(1).get("avatarId").asInt()).isBetween(1, 6).isNotEqualTo(4);
        assertThat(players.get(0).get("startPosition")).isNotEqualTo(players.get(1).get("startPosition"));
        assertThat(get(room, favouriteGuest).json().get("players")).isEqualTo(players);
    }

    /**
     * A random program can push a robot off the board or into a pit. The round then waits for that robot's player
     * to pick a facing, so answer until nobody is left to ask. Players missing from the map answer with the host's token.
     */
    private void answerRebootChoices(String gameId, Map<String, String> tokensByPlayerId) {
        for (int attempt = 0; attempt < 20; attempt++) {
            JsonNode waiting = null;
            for (JsonNode choice : get("/api/game/" + gameId + "/state", host).json().get("pendingChoices")) {
                if ("REBOOT_DIRECTION".equals(choice.get("kind").asString())) {
                    waiting = choice;
                    break;
                }
            }
            if (waiting == null) return;
            String token = tokensByPlayerId.getOrDefault(waiting.get("playerId").asString(), host);
            assertThat(post("/api/game/" + gameId + "/choice", token, Map.of("direction", "NORTH")).status()).isEqualTo(204);
        }
    }

    private List<String> hand(String gameId, String token) {
        Response response = get("/api/game/" + gameId + "/hand", token);
        assertThat(response.status()).isEqualTo(200);
        List<String> cards = new ArrayList<>();
        response.json().get("cards").forEach(card -> cards.add(card.asString()));
        return cards;
    }

    /**
     * Five cards from the hand, leaving Weasel and Sandbox Routine out so the round never stops for a choice, and
     * Again out because it cannot be programmed in the first register.
     */
    private static List<String> createProgram(List<String> hand) {
        return hand.stream().filter(card -> !card.endsWith("_ROUTINE") && !card.equals("AGAIN")).limit(5).toList();
    }

    private static Map<String, Object> registers(List<String> cards) {
        return Map.of("registers", cards);
    }

    /** Five copies of the card the player holds fewest of, which can never all be in a 9-card hand. */
    private static List<String> cardsNotInHand(List<String> hand) {
        String rarest = List.of("MOVE_1", "MOVE_2", "MOVE_3", "BACK_UP", "TURN_LEFT", "TURN_RIGHT", "U_TURN", "POWER_UP", "AGAIN")
                .stream()
                .min((a, b) -> Integer.compare(Collections.frequency(hand, a), Collections.frequency(hand, b)))
                .orElseThrow();
        return Collections.nCopies(5, rarest);
    }

    private static JsonNode robot(JsonNode state, String playerId) {
        for (JsonNode robot : state.get("robots")) {
            if (robot.get("playerId").asString().equals(playerId)) {
                return robot;
            }
        }
        throw new AssertionError("No robot for " + playerId);
    }
}
