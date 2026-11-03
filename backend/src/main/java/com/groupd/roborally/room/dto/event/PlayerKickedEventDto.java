package com.groupd.roborally.room.dto.event;

import com.groupd.roborally.room.model.KickReason;

public record PlayerKickedEventDto(String playerId, KickReason reason) { }
