package com.groupd.roborally.game.dto.response;

/** Coherent reconnect snapshot. The hand belongs only to the authenticated caller. */
public record GameRecoveryResultResponse(GameStateResultResponse state, PlayerHandResultResponse hand) {}
