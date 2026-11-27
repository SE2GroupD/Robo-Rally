package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.Direction;

/**
 * A laser firing in a BOARD_LASER or ROBOT_LASER phase: from its tile to the last tile of the beam. hitPlayerId is null
 * if it hit nobody; shooterPlayerId is the robot that fired it, null for a board laser.
 */
public record LaserBeamResponse(int x, int y, Direction direction, int endX, int endY, int beams, String hitPlayerId,
                                String shooterPlayerId) {

    public LaserBeamResponse(int x, int y, Direction direction, int endX, int endY, int beams, String hitPlayerId) {
        this(x, y, direction, endX, endY, beams, hitPlayerId, null);
    }
}
