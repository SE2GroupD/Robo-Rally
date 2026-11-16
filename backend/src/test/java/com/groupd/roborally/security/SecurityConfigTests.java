package com.groupd.roborally.security;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.Ed25519Signer;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.OctetKeyPair;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.OctetKeyPairGenerator;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Exercises the hand-written EdDSA decoder against a local JWKS endpoint. */
class SecurityConfigTests {

    private static final String ISSUER = "https://issuer.test";

    private static OctetKeyPair signingKey;
    private static OctetKeyPair otherKeyWithSameKid;
    private static RSAKey rsaKey;
    private static HttpServer jwksServer;

    private JwtDecoder decoder;

    @BeforeAll
    static void startJwksServer() throws Exception {
        signingKey = new OctetKeyPairGenerator(Curve.Ed25519).keyID("ed-key").generate();
        otherKeyWithSameKid = new OctetKeyPairGenerator(Curve.Ed25519).keyID("ed-key").generate();
        rsaKey = new RSAKeyGenerator(2048).keyID("rsa-key").generate();

        byte[] body = new JWKSet(List.of(signingKey.toPublicJWK(), rsaKey.toPublicJWK()))
                .toString().getBytes(StandardCharsets.UTF_8);
        jwksServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        jwksServer.createContext("/jwks.json", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        jwksServer.start();
    }

    @AfterAll
    static void stopJwksServer() {
        jwksServer.stop(0);
    }

    @BeforeEach
    void setUp() throws Exception {
        SecurityConfig config = new SecurityConfig();
        ReflectionTestUtils.setField(config, "jwkSetUri",
                "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/jwks.json");
        ReflectionTestUtils.setField(config, "issuer", ISSUER);
        decoder = config.createJwtDecoder();
    }

    private static JWTClaimsSet.Builder validClaims() {
        // JWT dates have whole-second precision.
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        return new JWTClaimsSet.Builder()
                .subject("player-1")
                .issuer(ISSUER)
                .issueTime(Date.from(now.minusSeconds(5)))
                .notBeforeTime(Date.from(now.minusSeconds(5)))
                .expirationTime(Date.from(now.plusSeconds(3600)))
                .claim("name", "Pilot");
    }

    private static String sign(OctetKeyPair key, String kid, JWTClaimsSet claims) throws Exception {
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.EdDSA).keyID(kid).build(), claims);
        jwt.sign(new Ed25519Signer(key));
        return jwt.serialize();
    }

    private void assertRejected(String token, String reason) {
        BadJwtException error = assertThrows(BadJwtException.class, () -> decoder.decode(token));
        assertTrue(error.getMessage().contains(reason), error.getMessage());
    }

    @Test
    void acceptsAValidTokenAndMapsDatesToInstants() throws Exception {
        JWTClaimsSet claims = validClaims().build();
        String token = sign(signingKey, "ed-key", claims);

        Jwt jwt = decoder.decode(token);

        assertEquals(token, jwt.getTokenValue());
        assertEquals("player-1", jwt.getSubject());
        assertEquals("Pilot", jwt.getClaimAsString("name"));
        assertEquals("ed-key", jwt.getHeaders().get("kid"));
        assertEquals(claims.getExpirationTime().toInstant(), jwt.getExpiresAt());
        assertEquals(claims.getIssueTime().toInstant(), jwt.getIssuedAt());
        assertEquals(claims.getNotBeforeTime().toInstant(), jwt.getNotBefore());
    }

    @Test
    void acceptsATokenWithoutNotBefore() throws Exception {
        Jwt jwt = decoder.decode(sign(signingKey, "ed-key", validClaims().notBeforeTime(null).build()));

        assertNull(jwt.getNotBefore());
    }

    @Test
    void rejectsMalformedTokens() {
        assertRejected("not-a-jwt", "Failed to decode JWT");
    }

    @Test
    void rejectsUnknownKeyIds() throws Exception {
        assertRejected(sign(signingKey, "missing-key", validClaims().build()), "No matching key found for kid: missing-key");
    }

    @Test
    void rejectsKeysThatAreNotEd25519() throws Exception {
        assertRejected(sign(signingKey, "rsa-key", validClaims().build()), "Expected OctetKeyPair");
    }

    @Test
    void rejectsTokensSignedByAnotherKey() throws Exception {
        assertRejected(sign(otherKeyWithSameKid, "ed-key", validClaims().build()), "Invalid EdDSA signature");
    }

    @Test
    void rejectsExpiredMissingExpiryAndNotYetValidTokens() throws Exception {
        Instant now = Instant.now();
        for (JWTClaimsSet claims : List.of(
                validClaims().expirationTime(Date.from(now.minusSeconds(60))).build(),
                validClaims().expirationTime(null).build(),
                validClaims().notBeforeTime(Date.from(now.plusSeconds(600))).build())) {
            assertRejected(sign(signingKey, "ed-key", claims), "expired");
        }
    }

    @Test
    void rejectsTokensFromAnotherIssuer() throws Exception {
        assertRejected(sign(signingKey, "ed-key", validClaims().issuer("https://evil.test").build()), "Invalid issuer");
        assertRejected(sign(signingKey, "ed-key", validClaims().issuer(null).build()), "Invalid issuer");
    }

    @Test
    void verifyCorsAllowsConfiguredOriginsOnApiRoutesOnly() {
        SecurityConfig config = new SecurityConfig();
        ReflectionTestUtils.setField(config, "allowedOrigins", new String[] {"http://localhost:5173"});
        var source = config.createCorsConfigurationSource();

        var cors = source.getCorsConfiguration(new MockHttpServletRequest("GET", "/api/games"));
        assertEquals(List.of("http://localhost:5173"), cors.getAllowedOrigins());
        assertEquals(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"), cors.getAllowedMethods());
        assertEquals(Boolean.TRUE, cors.getAllowCredentials());
        assertNull(source.getCorsConfiguration(new MockHttpServletRequest("GET", "/other")));
    }
}
