package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.PriorityAntenna;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;

/**
 * Decides the order robots take their turns in. The robot closest to the antenna goes first. Ties are broken by sweeping a line out of the dish, 
 * clockwise from the direction it faces - whoever it reaches first goes first.
 */
public final class PriorityResolver {

    private PriorityResolver() {
        // Holds only the priority rule; never instantiated.
    }

    public static List<Robot> calculateTurnOrder(PriorityAntenna antenna, Collection<Robot> robots) {
        return robots.stream()
                .sorted(Comparator
                        .comparingInt((Robot robot) -> antenna.position().calculateManhattanDistanceTo(robot.getPosition()))
                        .thenComparingDouble(robot -> calculateClockwiseAngle(antenna, robot.getPosition())))
                .toList();
    }

    /** 0 = straight out of the dish, growing clockwise, below 2*PI. */
    static double calculateClockwiseAngle(PriorityAntenna antenna, Position target) {
        double toTarget = Math.atan2(target.y() - antenna.position().y(), target.x() - antenna.position().x());
        double ahead = Math.atan2(antenna.facing().getDy(), antenna.facing().getDx());
        double angle = toTarget - ahead;
        return angle < 0 ? angle + 2 * Math.PI : angle;
    }
}
