package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.CardType;
import java.util.List;

public record PlayerHandResponse(
                String playerId,
                List<CardType> cards,
                int drawPileCount,
                int discardPileCount,
                List<CardType> lockedRegisters,
                boolean isLockedIn,
                List<CardType> draftRegisters,
                List<CardType> autoProgram,
                List<Integer> autoRegisterIndexes,
                Integer autoProgramRound) {
    public PlayerHandResponse(String playerId, List<CardType> cards, int drawPileCount, int discardPileCount,
            List<CardType> lockedRegisters, boolean isLockedIn) {
        this(playerId, cards, drawPileCount, discardPileCount, lockedRegisters, isLockedIn, List.of(), List.of(), List.of(), null);
    }

}