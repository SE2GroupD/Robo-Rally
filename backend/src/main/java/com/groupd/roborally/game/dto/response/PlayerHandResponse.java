package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import java.util.List;

public record PlayerHandResponse(
                String playerId,
                List<CardType> cards,
                int drawPileCount,
                int discardPileCount,
                List<CardType> lockedRegisters,
                boolean isLockedIn) {
}