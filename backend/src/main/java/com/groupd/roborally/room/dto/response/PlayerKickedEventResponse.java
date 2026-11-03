package com.groupd.roborally.room.dto.response;

import com.groupd.roborally.room.model.KickReason;

public record PlayerKickedEventResponse(String playerId, KickReason reason) { }
