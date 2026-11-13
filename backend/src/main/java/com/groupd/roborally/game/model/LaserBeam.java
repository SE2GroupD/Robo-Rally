package com.groupd.roborally.game.model;

/**
 * One board laser firing: from its tile ({@code x}, {@code y}) in {@code direction} up to and including its
 * last tile ({@code endX}, {@code endY}): the robot it hit, or where a wall, the antenna or the map edge stopped it.
 * {@code hitPlayerId} is null when the beam hit nobody; {@code beams} is how many damage cards a hit deals.
 */
public record LaserBeam(int x, int y, Direction direction, int endX, int endY, int beams, String hitPlayerId) {
}
