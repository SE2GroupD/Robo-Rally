package com.example.demo.game.api;

import com.example.demo.game.domain.CardType;
import java.util.List;

public record PlayerHandDto(
                String playerId,
                List<CardType> cards,
                int drawPileCount,
                int discardPileCount,
                List<CardType> lockedRegisters,
                boolean isLockedIn) {
}