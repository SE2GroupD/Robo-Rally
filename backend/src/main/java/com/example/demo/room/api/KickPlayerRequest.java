package com.example.demo.room.api;

import com.example.demo.room.domain.KickReason;

/** The reason is optional: the host may kick without giving one. */
public record KickPlayerRequest(String playerId, KickReason reason) { }
