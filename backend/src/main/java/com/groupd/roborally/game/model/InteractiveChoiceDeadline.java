package com.groupd.roborally.game.model;

import java.time.Duration;
import java.time.Instant;
import java.util.Objects;

/** Server-owned deadline for one interactive card choice. */
public record InteractiveChoiceDeadline(String playerId, int registerNumber, Instant expiresAt) {
    public static final Duration CHOICE_DURATION = Duration.ofSeconds(15);

    public InteractiveChoiceDeadline {
        Objects.requireNonNull(playerId, "playerId");
        Objects.requireNonNull(expiresAt, "expiresAt");
    }

    public static InteractiveChoiceDeadline start(String playerId, int registerNumber, Instant now) {
        return new InteractiveChoiceDeadline(playerId, registerNumber, now.plus(CHOICE_DURATION));
    }

    public boolean hasExpired(Instant now) {
        return !now.isBefore(expiresAt);
    }
}
