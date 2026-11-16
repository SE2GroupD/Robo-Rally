package com.groupd.roborally.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

// Nimbus imports for dynamic key selection and manual EdDSA verification
import com.nimbusds.jose.crypto.Ed25519Verifier;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKMatcher;
import com.nimbusds.jose.jwk.JWKSelector;
import com.nimbusds.jose.jwk.OctetKeyPair;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.nimbusds.jose.util.DefaultResourceRetriever;

import java.net.URI;
import java.util.Arrays;
import java.util.Date;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    // Add a logger field to SecurityConfig:
    private static final org.slf4j.Logger LOGGER = org.slf4j.LoggerFactory.getLogger(SecurityConfig.class);

    @Value("${app.cors.allowed-origins}")
    private String[] allowedOrigins;

    @Value("${spring.jwk.set-uri}")
    private String jwkSetUri;

    @Value("${spring.jwt.issuer}")
    private String issuer;

    @Bean("filterChain")
    public SecurityFilterChain createSecurityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(createCorsConfigurationSource()))
                .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/public/**").permitAll()
                        .requestMatchers("/api/ws-roborally/**").permitAll()
                        .requestMatchers("/api").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()));

        return http.build();
    }

    // Update createJwtDecoder() in SecurityConfig.java:
    @Bean("jwtDecoder")
    public JwtDecoder createJwtDecoder() throws Exception {
        DefaultResourceRetriever resourceRetriever = new DefaultResourceRetriever(5_000, 5_000);
        JWKSource<SecurityContext> jwkSource = JWKSourceBuilder
                .create(URI.create(jwkSetUri).toURL(), resourceRetriever)
                .retrying(true)
                .rateLimited(5_000)
                .build();

        return token -> {
            try {
                SignedJWT signedJWT = SignedJWT.parse(token);
                String kid = signedJWT.getHeader().getKeyID();

                JWKSelector selector = new JWKSelector(new JWKMatcher.Builder().keyID(kid).build());
                List<JWK> jwks = jwkSource.get(selector, null);

                if (jwks.isEmpty()) {
                    throw new BadJwtException("No matching key found for kid: " + kid);
                }

                JWK jwk = jwks.get(0);
                if (!(jwk instanceof OctetKeyPair okp)) {
                    throw new BadJwtException("Expected OctetKeyPair for EdDSA signature verification");
                }

                Ed25519Verifier verifier = new Ed25519Verifier(okp);
                if (!signedJWT.verify(verifier)) {
                    throw new BadJwtException("Invalid EdDSA signature");
                }

                JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
                Date now = new Date();

                if (claims.getExpirationTime() == null || !claims.getExpirationTime().after(now)
                        || (claims.getNotBeforeTime() != null && claims.getNotBeforeTime().after(now))) {
                    throw new BadJwtException("Token is missing expiration, is not valid yet, or has expired");
                }

                if (!issuer.equals(claims.getIssuer())) {
                    throw new BadJwtException("Invalid issuer");
                }

                return Jwt.withTokenValue(token)
                        .headers(headers -> signedJWT.getHeader().toJSONObject().forEach((key, value) -> {
                            if (value != null) {
                                headers.put(key, value);
                            }
                        }))
                        .claims(claimValues -> claims.getClaims().forEach((key, value) -> {
                            if (value == null) {
                                return;
                            }
                            claimValues.put(key, value instanceof Date date ? date.toInstant() : value);
                        }))
                        .build();

            } catch (Exception exception) {
                LOGGER.warn("JWT validation failed", exception);
                throw new BadJwtException("Failed to decode JWT: " + exception.getMessage(), exception);
            }
        };
    }

    @Bean("corsConfigurationSource")
    public CorsConfigurationSource createCorsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(Arrays.asList(allowedOrigins));
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);
        return source;
    }
}