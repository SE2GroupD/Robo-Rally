package com.groupd.roborally.room.exception;

import com.groupd.roborally.room.model.KickReason;
/** Thrown when a player the host kicked asks for the room, so they can be told why they were removed. */
public class PlayerKickedException extends RuntimeException {
    private final KickReason kickReason;

    public PlayerKickedException(KickReason kickReason) {
        super("The host removed you from this room.");
        this.kickReason = kickReason;
    }

    /** Null when the host gave no reason. */
    public KickReason getKickReason() {
        return kickReason;
    }
}
