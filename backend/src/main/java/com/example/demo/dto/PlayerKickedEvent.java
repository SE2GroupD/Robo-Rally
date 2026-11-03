package com.example.demo.dto;

import com.example.demo.model.KickReason;

public record PlayerKickedEvent(String playerId, KickReason reason) { }
