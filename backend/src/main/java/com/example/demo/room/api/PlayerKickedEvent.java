package com.example.demo.room.api;

import com.example.demo.room.domain.KickReason;

public record PlayerKickedEvent(String playerId, KickReason reason) { }
