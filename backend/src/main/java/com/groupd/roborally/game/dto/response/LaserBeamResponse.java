package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.Direction;

/** A board laser firing in a BOARD_LASER phase: from its tile to the last tile of the beam; hitPlayerId is null if it hit nobody. */
public record LaserBeamResponse(int x, int y, Direction direction, int endX, int endY, int beams, String hitPlayerId) {
}
