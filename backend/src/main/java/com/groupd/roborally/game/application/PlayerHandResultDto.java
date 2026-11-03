package com.groupd.roborally.game.application;

import com.groupd.roborally.game.domain.CardType;
import java.util.List;

public record PlayerHandResultDto(
                String playerId,
                List<CardType> cards,
                int drawPileCount,
                int discardPileCount,
                List<CardType> lockedRegisters,
                boolean isLockedIn) {
    public PlayerHandResultDto {
        cards = List.copyOf(cards);
        lockedRegisters = List.copyOf(lockedRegisters);
    }
}