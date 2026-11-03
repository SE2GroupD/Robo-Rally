package com.example.demo.exception;

import com.example.demo.model.KickReason;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Thrown when a player the host kicked asks for the room, so they can be told why they were removed. */
public class PlayerKickedException extends ResponseStatusException {
    private final KickReason kickReason;

    public PlayerKickedException(KickReason kickReason) {
        super(HttpStatus.FORBIDDEN, "The host removed you from this room.");
        this.kickReason = kickReason;
    }

    /** Null when the host gave no reason. */
    public KickReason getKickReason() {
        return kickReason;
    }
}
