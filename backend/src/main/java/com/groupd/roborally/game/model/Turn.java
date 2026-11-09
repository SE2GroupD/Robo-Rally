package com.groupd.roborally.game.model;

/** Turn on the spot by {@code degree}: 90 clockwise, -90 counter-clockwise or 180. */
public record Turn(int degree) implements ProgrammingCard {
    public static final int RIGHT = 90;
    public static final int LEFT = -90;
    public static final int U_TURN = 180;

    public Turn {
        if (degree != RIGHT && degree != LEFT && degree != U_TURN) {
            throw new IllegalArgumentException("A turn card turns 90, -90 or 180 degrees.");
        }
    }

    @Override
    public CardType type() {
        return switch (degree) {
            case RIGHT -> CardType.TURN_RIGHT;
            case LEFT -> CardType.TURN_LEFT;
            default -> CardType.U_TURN;
        };
    }

    /** The facing after playing this card. */
    public Direction applyTo(Direction facing) {
        return switch (degree) {
            case RIGHT -> facing.rotateRight();
            case LEFT -> facing.rotateLeft();
            default -> facing.getOppositeDirection();
        };
    }
}
