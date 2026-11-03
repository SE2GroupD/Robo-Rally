package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import java.util.List;

public record PlayerHandResultResponse(
                String playerId,
                List<CardType> cards,
                int drawPileCount,
                int discardPileCount,
                List<CardType> lockedRegisters,
                boolean isLockedIn) {
    public PlayerHandResultResponse {
        cards = List.copyOf(cards);
        lockedRegisters = List.copyOf(lockedRegisters);
    }
}