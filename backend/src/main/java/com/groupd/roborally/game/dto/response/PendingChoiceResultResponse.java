package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.ChoiceKind;
import com.groupd.roborally.game.model.Direction;

import java.util.List;

/**
 * A player the round is waiting on. For {@code kind} CARD: which card needs a choice and what they can pick
 * ({@code options}). For REBOOT_DIRECTION: the player's robot rebooted and they pick one of {@code directions}.
 */
public record PendingChoiceResultResponse(String playerId, int registerNumber, CardType card, List<CardType> options,
        ChoiceKind kind, List<Direction> directions, java.time.Instant deadline, java.util.UUID presentationId) {
    public PendingChoiceResultResponse {
        options = List.copyOf(options);
        directions = List.copyOf(directions);
    }

    public PendingChoiceResultResponse(String playerId, int registerNumber, CardType card, List<CardType> options,
            ChoiceKind kind, List<Direction> directions) {
        this(playerId, registerNumber, card, options, kind, directions, null, null);
    }

    public PendingChoiceResultResponse(String playerId, int registerNumber, CardType card, List<CardType> options) {
        this(playerId, registerNumber, card, options, ChoiceKind.CARD, List.of(), null, null);
    }
}
