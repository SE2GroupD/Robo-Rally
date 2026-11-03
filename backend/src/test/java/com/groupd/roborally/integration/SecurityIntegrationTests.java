package com.groupd.roborally.integration;

import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** The real filter chain and EdDSA decoder, reached over HTTP. */
class SecurityIntegrationTests extends IntegrationTestBase {

    private static final Map<String, Object> CREATE_ROOM = Map.of("playerName", "Ada");

    @Test
    void verifyHealthEndpointIsPublic() {
        Response response = get("/api", null);

        assertThat(response.status()).isEqualTo(200);
        assertThat(response.body()).contains("Robo Rally Backend is up and running");
    }

    @Test
    void verifyProtectedEndpointsRejectRequestsWithoutAToken() {
        assertThat(get("/api/maps", null).status()).isEqualTo(401);
        assertThat(post("/api/games", null, CREATE_ROOM).status()).isEqualTo(401);
        assertThat(get("/api/game/" + UUID.randomUUID() + "/state", null).status()).isEqualTo(401);
    }

    @Test
    void verifyValidSignedTokenIsAccepted() {
        Response response = post("/api/games", TestAuthServer.tokenFor("pilot-valid"), CREATE_ROOM);

        assertThat(response.status()).isEqualTo(201);
        // The player id comes from the token subject, never from the request body.
        assertThat(response.json().get("hostPlayerId").asString()).isEqualTo("pilot-valid");
    }

    @Test
    void verifyExpiredTokenIsRejected() {
        assertThat(post("/api/games", TestAuthServer.expiredTokenFor("pilot"), CREATE_ROOM).status()).isEqualTo(401);
    }

    @Test
    void verifyTokenFromAnotherIssuerIsRejected() {
        assertThat(post("/api/games", TestAuthServer.tokenFromWrongIssuer("pilot"), CREATE_ROOM).status()).isEqualTo(401);
    }

    @Test
    void verifyTokenSignedWithAnUnknownKeyIsRejected() {
        assertThat(post("/api/games", TestAuthServer.forgedTokenFor("pilot"), CREATE_ROOM).status()).isEqualTo(401);
    }

    @Test
    void verifyGarbageTokenIsRejected() {
        assertThat(get("/api/maps", "not-a-jwt").status()).isEqualTo(401);
    }

    @Test
    void verifyPlayerCannotReadARoomTheyAreNotIn() {
        Response created = post("/api/games", TestAuthServer.tokenFor("room-owner"), CREATE_ROOM);
        String gameId = created.json().get("gameId").asString();

        Response intruder = get("/api/games/" + gameId, TestAuthServer.tokenFor("intruder"));

        assertThat(intruder.status()).isEqualTo(403);
    }
}
