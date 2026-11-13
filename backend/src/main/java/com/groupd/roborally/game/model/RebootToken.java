package com.groupd.roborally.game.model;

/** The reboot token of a game board. A robot that reboots is placed on it; the arrow is the way it pushes an occupant. */
public record RebootToken(Direction direction) {
    public RebootToken {
        if (direction == null) throw new IllegalArgumentException("A reboot token needs an arrow direction.");
    }
}
