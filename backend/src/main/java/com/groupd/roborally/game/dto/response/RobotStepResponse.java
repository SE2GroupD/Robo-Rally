package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;

/**
 * One robot's card in one register, and where it ended up afterwards. When {@code card} is SPAM,
 * {@code replacement} is the card that was played in its place (null if the deck had none left).
 * {@code damageTaken} counts the SPAM cards the robot received in this phase, and {@code rebooted}
 * says it fell off the board or into a pit and was put back on a reboot token or start space;
 * {@code fellX}/{@code fellY} is the pit or off-board space it fell into (possibly outside the map).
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
