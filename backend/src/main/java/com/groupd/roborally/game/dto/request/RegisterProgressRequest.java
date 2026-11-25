package com.groupd.roborally.game.dto.request;

/**
 * How many of their 5 registers a player has filled while programming. Only the number is sent, never which
 * cards sit in which registers.
 */
public record RegisterProgressRequest(Integer filledRegisters, Integer expectedRound) {
}
