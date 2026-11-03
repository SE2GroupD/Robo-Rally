package com.groupd.roborally.room.dto.requests;

import com.groupd.roborally.room.model.KickReason;

/** The reason is optional: the host may kick without giving one. */
public record KickPlayerRequest(String playerId, KickReason reason) { }
