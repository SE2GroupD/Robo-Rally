package com.groupd.roborally.game.model;

/**
 * A player's robot: position and facing. Anything that moves a robot across the
 * board (cards, belts, pushing) lives in MovementResolver, since it needs to know
 * about walls and other robots.
 */
public class Robot {

    private final String playerId;
    private final Position startPosition;
    private Position position;
    private Direction direction;

    public Robot(String playerId, Position startPosition, Direction startDirection) {
        this.playerId = playerId;
        this.startPosition = startPosition;
        this.position = startPosition;
        this.direction = startDirection;
    }

    public String getPlayerId() { return playerId; }
    public Position getPosition() { return position; }
    public Direction getDirection() { return direction; }
    /** The start space the robot was placed on; it reboots here when it falls from the start board. */
    public Position getStartPosition() { return startPosition; }

    public void moveTo(Position newPosition) { position = newPosition; }
    public void faceTowards(Direction newDirection) { direction = newDirection; }

    public void turnRight() { direction = direction.rotateRight(); }
    public void turnLeft() { direction = direction.rotateLeft(); }
    public void turnAround() { direction = direction.getOppositeDirection(); }
}
