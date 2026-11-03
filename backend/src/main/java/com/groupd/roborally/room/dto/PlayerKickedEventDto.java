package com.groupd.roborally.room.dto;

import com.groupd.roborally.room.model.KickReason;

public record PlayerKickedEventDto(String playerId, KickReason reason) { }
