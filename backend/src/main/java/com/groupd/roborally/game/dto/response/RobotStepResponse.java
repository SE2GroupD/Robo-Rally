package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;

/**
 * One robot's card in one register, and where it ended up afterwards. When {@code card} is SPAM,
 * {@code replacement} is the card that was played in its place (null if the deck had none left; WORM if
 * it drew one, which reboots the robot). The same goes for TROJAN_HORSE, which also gives the robot 2 SPAM
 * (counted in {@code damageTaken}), and for an AGAIN that follows a Trojan Horse: it plays the top card of the deck
 * instead of repeating it. When {@code card} is WORM there is no replacement.
 * {@code damageTaken} counts the SPAM cards the robot received in this phase, and {@code rebooted}
 * says it was put back on a reboot token or start space, after falling off the board or into a pit or
 * because a Worm activated; {@code fellX}/{@code fellY} is the pit or off-board space it fell into
 * (possibly outside the map), null if it did not fall, as when a Worm caused the reboot.
 */
public record RobotStepResponse(String playerId, CardType card, int x, int y, Direction direction,
                                CardType replacement, int damageTaken, boolean rebooted, Integer fellX, Integer fellY) {

    public RobotStepResponse(String playerId, CardType card, int x, int y, Direction direction,
                             CardType replacement, int damageTaken, boolean rebooted) {
        this(playerId, card, x, y, direction, replacement, damageTaken, rebooted, null, null);
    }

    public RobotStepResponse(String playerId, CardType card, int x, int y, Direction direction) {
        this(playerId, card, x, y, direction, null, 0, false, null, null);
    }
}
