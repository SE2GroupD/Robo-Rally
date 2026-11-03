package com.groupd.roborally.room.api;

import com.groupd.roborally.room.domain.KickReason;

public record PlayerKickedEventDto(String playerId, KickReason reason) { }
