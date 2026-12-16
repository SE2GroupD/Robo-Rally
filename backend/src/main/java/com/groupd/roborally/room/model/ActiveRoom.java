package com.groupd.roborally.room.model;

import java.time.Instant;

/** An ongoing STARTED room a player belongs to, enriched with live pause state. */
public record ActiveRoom(GameRoom room, boolean paused, Instant pauseEndsAt) {
}
