package com.groupd.roborally.game.dto.request;

import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;

/**
 * A player's answer to what the round is waiting on: {@code choice} for an interactive card (e.g. TURN_RIGHT for
 * Weasel Routine or MOVE_2 for Sandbox Routine), or {@code direction} for the facing of a rebooted robot.
 */
public record ChooseActionRequest(CardType choice, Integer expectedRound, Direction direction, java.time.Instant expectedDeadline) {
    public ChooseActionRequest(CardType choice, Integer expectedRound) { this(choice, expectedRound, null, null); }
    public ChooseActionRequest(CardType choice) { this(choice, null, null, null); }

}
