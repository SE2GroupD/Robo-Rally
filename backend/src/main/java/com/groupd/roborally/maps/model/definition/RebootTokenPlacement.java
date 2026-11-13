package com.groupd.roborally.maps.model.definition;

import com.groupd.roborally.game.model.Direction;

/**
 * A reboot token of a course. Like checkpoints, tokens belong to the course and not to a board template:
 * the same board can have a token in one course and none in another. {@code x} and {@code y} are
 * tile coordinates on the board {@code boardId} (a start board or a game board); {@code direction} is the arrow.
 */
public record RebootTokenPlacement(String boardId, Integer x, Integer y, Direction direction) {
}
