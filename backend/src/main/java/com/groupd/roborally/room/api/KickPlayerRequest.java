package com.groupd.roborally.room.api;

import com.groupd.roborally.room.domain.KickReason;

/** The reason is optional: the host may kick without giving one. */
public record KickPlayerRequest(String playerId, KickReason reason) { }
