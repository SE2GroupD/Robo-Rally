package com.groupd.roborally.integration;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.Ed25519Signer;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.OctetKeyPair;
import com.nimbusds.jose.jwk.gen.OctetKeyPairGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

/**
 * Stands in for Neon Auth: a local JWKS endpoint plus a signer for real EdDSA tokens,
 * so the production SecurityConfig decoder is exercised unchanged.
 */
public final class TestAuthServer {

    public static final String ISSUER = "https://auth.integration.test";
    private static final String KID = "integration-key";

    private static final OctetKeyPair SIGNING_KEY;
    private static final OctetKeyPair FOREIGN_KEY;
    private static final HttpServer SERVER;

    static {
        try {
            SIGNING_KEY = new OctetKeyPairGenerator(Curve.Ed25519).keyID(KID).generate();
            FOREIGN_KEY = new OctetKeyPairGenerator(Curve.Ed25519).keyID(KID).generate();

            byte[] body = new JWKSet(SIGNING_KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
            SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            SERVER.createContext("/jwks.json", exchange -> {
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
                exchange.close();
            });
            SERVER.start();
        } catch (Exception e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    private TestAuthServer() {
    }

    public static String jwksUri() {
        return "http://127.0.0.1:" + SERVER.getAddress().getPort() + "/jwks.json";
    }

    /** A valid token for the given player id (the JWT subject). */
    public static String tokenFor(String subject) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        return sign(SIGNING_KEY, claims(subject, ISSUER, now.plusSeconds(3600)));
    }

    public static String expiredTokenFor(String subject) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        return sign(SIGNING_KEY, claims(subject, ISSUER, now.minusSeconds(60)));
    }

    public static String tokenFromWrongIssuer(String subject) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        return sign(SIGNING_KEY, claims(subject, "https://evil.example", now.plusSeconds(3600)));
    }

    /** Same kid as the trusted key, but signed by a key the server has never seen. */
    public static String forgedTokenFor(String subject) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        return sign(FOREIGN_KEY, claims(subject, ISSUER, now.plusSeconds(3600)));
    }

    private static JWTClaimsSet claims(String subject, String issuer, Instant expiresAt) {
        Instant issuedAt = expiresAt.minusSeconds(3600 * 2);
        return new JWTClaimsSet.Builder()
                .subject(subject)
                .issuer(issuer)
                .issueTime(Date.from(issuedAt))
                .expirationTime(Date.from(expiresAt))
                .build();
    }

    private static String sign(OctetKeyPair key, JWTClaimsSet claims) {
        try {
            SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.EdDSA).keyID(KID).build(), claims);
            jwt.sign(new Ed25519Signer(key));
            return jwt.serialize();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
