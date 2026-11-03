package com.groupd.roborally.room.domain;

/** Why the host removed a player from the lobby; the kicked player is shown the reason. */
public enum KickReason {
    INACTIVE,
    NOT_READY,
    INAPPROPRIATE_NAME,
    OTHER
}
