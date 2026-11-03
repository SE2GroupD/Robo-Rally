package com.groupd.roborally.game.dto.response;

/** Coherent reconnect snapshot. The hand belongs only to the authenticated caller. */
public record GameRecoveryResponse(GameStateResponse state, PlayerHandResponse hand) {}
