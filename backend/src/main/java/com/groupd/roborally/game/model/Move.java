package com.groupd.roborally.game.model;

/** Move forward {@code distance} (1 to 3) spaces. */
public record Move(int distance) implements ProgrammingCard {
    public Move {
        if (distance < 1 || distance > 3) {
            throw new IllegalArgumentException("A move card moves 1 to 3 spaces.");
        }
    }

    @Override
    public CardType type() {
        return switch (distance) {
            case 1 -> CardType.MOVE_1;
            case 2 -> CardType.MOVE_2;
            default -> CardType.MOVE_3;
        };
    }
}
