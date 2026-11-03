package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.CardType;
import java.util.List;

public record PlayerHandDto(
                String playerId,
                List<CardType> cards,
                int drawPileCount,
                int discardPileCount,
                List<CardType> lockedRegisters,
                boolean isLockedIn) {
}