package com.groupd.roborally.game.model;

/**
 * One robot's card in one register, and where it ended up afterwards. {@code replacement} is the
 * card played instead when {@code card} was a damage card (null if the deck had nothing to play),
 * {@code damageTaken} the damage cards the robot got in this phase and {@code rebooted} whether it fell; {@code fellX}/{@code fellY} is the pit or off-map space
 * it fell into (they may lie outside the map), null if it did not fall.
 */
public record RobotActionSnapshot(String playerId, CardType card, int x, int y, Direction direction,
                                  CardType replacement, int damageTaken, boolean rebooted, Integer fellX, Integer fellY) {

    public RobotActionSnapshot(String playerId, CardType card, int x, int y, Direction direction,
                               CardType replacement, int damageTaken, boolean rebooted) {
        this(playerId, card, x, y, direction, replacement, damageTaken, rebooted, null, null);
    }

    public RobotActionSnapshot(String playerId, CardType card, int x, int y, Direction direction) {
        this(playerId, card, x, y, direction, null, 0, false, null, null);
    }
}
