package com.groupd.roborally.game.service;

import java.time.Instant;

/** Lightweight read-only summary of an active game session for menu listings and pause reminders. */
public record ActiveGameStatus(boolean over, boolean paused, Instant pauseEndsAt) {
    public static final ActiveGameStatus NOT_STARTED = new ActiveGameStatus(false, false, null);
}
