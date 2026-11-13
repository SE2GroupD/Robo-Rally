package com.groupd.roborally.game.model;

/**
 * A board laser on a tile. It fires from its own tile in {@code direction}; {@code beams} is 1 for a
 * single laser and 2 or 3 for a double or triple laser, and is also the number of damage cards dealt.
 */
public record Laser(Direction direction, int beams) {
    public Laser {
        if (direction == null) throw new IllegalArgumentException("A laser needs a direction.");
        if (beams < 1 || beams > 3) throw new IllegalArgumentException("A laser has 1 to 3 beams.");
    }
}
