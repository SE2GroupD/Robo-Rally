package com.example.demo.service.engine;

import com.example.demo.model.Conveyor;
import com.example.demo.model.Direction;
import com.example.demo.model.GameBoard;
import com.example.demo.model.Position;
import com.example.demo.model.Robot;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The movement rules shared by several phases. Walls and the board edge block
 * everything that moves; cards push other robots, belts and panels don't.
 */
final class Movement {

    private Movement() {
    }

    /** Moves one tile at a time; once blocked, the remaining spaces are lost. */
    public static void move(RoundContext ctx, Robot robot, Direction direction, int spaces) {
        for (int i = 0; i < spaces; i++) {
            if (!push(ctx, robot, direction)) return;
        }
    }

    /**
     * Moves a robot one tile, pushing any robot in the way (which may push the
     * next one, and so on). If the robot, or anything it pushes, would hit a wall
     * or the board edge, nothing moves and false is returned.
     */
    public static boolean push(RoundContext ctx, Robot robot, Direction direction) {
        if (!ctx.board().canMove(robot.getPosition(), direction)) return false;

        Position target = robot.getPosition().moveIn(direction, 1);
        Robot blocker = ctx.robotAt(target, robot);
        if (blocker != null && !push(ctx, blocker, direction)) return false;

        robot.moveTo(target);
        return true;
    }

    /** Moves every robot standing on a belt (only express belts if expressOnly) one tile. */
    public static void moveOnBelts(RoundContext ctx, boolean expressOnly) {
        GameBoard board = ctx.board();
        Map<Robot, Position> moves = new LinkedHashMap<>();
        Map<Robot, Direction> travel = new HashMap<>();
        for (Robot robot : ctx.robots()) {
            Conveyor belt = board.conveyorAt(robot.getPosition());
            if (belt == null || (expressOnly && !belt.isExpress())) continue;
            if (!board.canMove(robot.getPosition(), belt.direction())) continue; // wall or edge
            moves.put(robot, robot.getPosition().moveIn(belt.direction(), 1));
            travel.put(robot, belt.direction());
        }
        for (Robot robot : applyMoves(ctx, moves)) {
            // A robot carried onto a belt that bends is turned with it.
            Conveyor landed = board.conveyorAt(robot.getPosition());
            if (landed == null) continue;
            Direction moved = travel.get(robot);
            if (landed.direction() == moved.rotateRight()) robot.turnRight();
            else if (landed.direction() == moved.rotateLeft()) robot.turnLeft();
        }
    }

    /**
     * Applies simultaneous one-tile moves (belts, panels). A move is cancelled
     * when two robots target the same tile, when the target holds a robot that is
     * not moving, or when two robots would swap places. Repeats until nothing
     * changes (cancelling one move can block another). Returns the robots that moved.
     */
    public static List<Robot> applyMoves(RoundContext ctx, Map<Robot, Position> moves) {
        boolean changed = true;
        while (changed) {
            changed = false;

            Map<Position, List<Robot>> byTarget = new HashMap<>();
            moves.forEach((robot, target) -> byTarget.computeIfAbsent(target, k -> new ArrayList<>()).add(robot));
            for (List<Robot> group : byTarget.values()) {
                if (group.size() > 1) {
                    group.forEach(moves::remove);
                    changed = true;
                }
            }

            for (Robot robot : new ArrayList<>(moves.keySet())) {
                Position target = moves.get(robot);
                if (target == null) continue;
                Robot other = ctx.robotAt(target, robot);
                if (other == null) continue;
                Position otherTarget = moves.get(other);
                if (otherTarget == null || otherTarget.equals(robot.getPosition())) {
                    moves.remove(robot);
                    changed = true;
                }
            }
        }
        List<Robot> moved = new ArrayList<>(moves.keySet());
        moves.forEach(Robot::moveTo);
        return moved;
    }
}
