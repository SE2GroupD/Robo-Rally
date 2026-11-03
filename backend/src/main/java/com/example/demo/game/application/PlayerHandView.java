package com.example.demo.game.application;

import com.example.demo.game.domain.CardType;
import java.util.List;

public record PlayerHandView(
                String playerId,
                List<CardType> cards,
                int drawPileCount,
                int discardPileCount,
                List<CardType> lockedRegisters,
                boolean isLockedIn) {
    public PlayerHandView {
        cards = List.copyOf(cards);
        lockedRegisters = List.copyOf(lockedRegisters);
    }
}