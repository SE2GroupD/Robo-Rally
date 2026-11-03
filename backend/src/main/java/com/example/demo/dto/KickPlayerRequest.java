package com.example.demo.dto;

import com.example.demo.model.KickReason;

/** The reason is optional: the host may kick without giving one. */
public record KickPlayerRequest(String playerId, KickReason reason) { }
