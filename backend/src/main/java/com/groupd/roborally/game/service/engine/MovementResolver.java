package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.Again;
import com.groupd.roborally.game.model.BackUp;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.Conveyor;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GearRotation;
import com.groupd.roborally.game.model.Laser;
import com.groupd.roborally.game.model.LaserBeam;
import com.groupd.roborally.game.model.Move;
import com.groupd.roborally.game.model.PlayerDecks;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.PushPanel;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.RoundResolution;
import com.groupd.roborally.game.model.TrojanHorse;
import com.groupd.roborally.game.model.Turn;
import com.groupd.roborally.game.model.Worm;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BooleanSupplier;

/**
 * Resolves one activation phase register by register. Walls and the antenna block everything that
 * moves; cards push other robots, belts and panels don't. A robot that moves off the map or onto a
 * pit stops there and reboots. Board lasers damage the first robot in their line of fire.
 */
public class MovementResolver {

    /** SPAM cards a robot takes when it reboots. */
    public static final int REBOOT_DAMAGE = 2;

    @FunctionalInterface
    public interface RegisterCallback {
        /**
         * Called after every step of every register, in activation order.
         * cardsPlayed is only filled for the CARD phase (the card as programmed,
         * so AGAIN stays AGAIN).
         */
        void handlePhaseResolved(int registerNumber, ActivationStep phase, Map<Robot, Card> cardsPlayed);
    }

    private enum StepResult { BLOCKED, MOVED, FELL }

    /** Where a robot is while it is being put on its reboot token: nowhere on the map. */
    private static final Position OFF_MAP = new Position(Integer.MIN_VALUE, Integer.MIN_VALUE);

    /** Everything one call to advance() works on. */
    private record Context(GameMap map, List<Robot> robots, RoundResolution round, PlayerDecks decks) {
        Robot findRobotAt(Position position, Robot except) {
            for (Robot other : robots) {
                if (other != except && other.getPosition().equals(position)) return other;
            }
            return null;
        }
    }

    /** Resolves a whole round in one go, for programs that need no choices. */
    public void resolveRound(GameMap gameMap, Map<Robot, List<Card>> programmedRegisters,
                             RegisterCallback callback) {
        resolveRound(gameMap, programmedRegisters, callback, () -> true);
    }

    public void resolveRound(GameMap gameMap, Map<Robot, List<Card>> programmedRegisters,
                             RegisterCallback callback, BooleanSupplier shouldContinue) {
        RoundResolution round = new RoundResolution(programmedRegisters);
        advance(gameMap, round, callback, shouldContinue);
        if (!round.isFinished()) {
            throw new IllegalStateException("This round waits for a choice; resolve it with advance().");
        }
    }

    public void advance(GameMap gameMap, RoundResolution round,
                        RegisterCallback callback, BooleanSupplier shouldContinue) {
        advance(gameMap, round, PlayerDecks.NONE, callback, shouldContinue);
    }

    /**
     * Resolves registers until the round ends or it has to wait for a player: the robot whose turn it
     * is has a card that needs a choice nobody has made yet, or a robot rebooted and has no facing yet
     * (see RoundResolution#getPlayersAwaitingChoice). Call again once the choice is in. A register that
     * stops halfway reports its CARD phase twice: the cards played before the stop, then the rest.
     */
    public void advance(GameMap gameMap, RoundResolution round, PlayerDecks decks,
                        RegisterCallback callback, BooleanSupplier shouldContinue) {
        while (!round.isActivationComplete()) {
            // A rebooted robot's player has to choose its facing before anything else happens.
            if (round.hasPendingRebootChoice()) return;

            int registerNumber = round.getNextRegister();
            List<Robot> robots = List.copyOf(round.getProgrammed().keySet());
            Context context = new Context(gameMap, robots, round, decks);

            switch (round.getNextStep()) {
                case CARD -> {
                    round.revealCurrentRegister();
                    //making sure that order isnt recalculated during special interaction cards, calculating order according to antenna here
                    if (round.isAtRegisterStart()) {
                        gameMap.getAntenna().ifPresent(antenna ->
                                round.setTurnOrder(PriorityResolver.calculateTurnOrder(antenna, round.getProgrammed().keySet())));
                    }
                    Map<Robot, Card> played = applyProgrammingCards(context, registerNumber);
                    if (round.getCurrentRobot() != null) {
                        // Stopped at a robot's turn to wait for its player's choice.
                        if (!played.isEmpty()) notify(callback, registerNumber, ActivationStep.CARD, played);
                        return;
                    }
                    notify(callback, registerNumber, ActivationStep.CARD, played);
                }
                case EXPRESS_BELT -> {
                    moveOnBelts(context, true);
                    notify(callback, registerNumber, ActivationStep.EXPRESS_BELT, Map.of());
                }
                case BELT -> {
                    moveOnBelts(context, false);
                    notify(callback, registerNumber, ActivationStep.BELT, Map.of());
                }
                case PUSH_PANEL -> {
                    applyPushPanels(context, registerNumber);
                    notify(callback, registerNumber, ActivationStep.PUSH_PANEL, Map.of());
                }
                case GEAR -> {
                    applyGears(context);
                    notify(callback, registerNumber, ActivationStep.GEAR, Map.of());
                }
                case BOARD_LASER -> {
                    fireBoardLasers(context);
                    notify(callback, registerNumber, ActivationStep.BOARD_LASER, Map.of());
                }
                case ROBOT_LASER -> {
                    fireRobotLasers(context);
                    notify(callback, registerNumber, ActivationStep.ROBOT_LASER, Map.of());
                }
            }
            round.completeStep(shouldContinue);
        }
    }

    private void notify(RegisterCallback callback, int register, ActivationStep phase, Map<Robot, Card> cards) {
        if (callback != null) callback.handlePhaseResolved(register, phase, cards);
    }

    // cards

    /** Plays cards in priority order, stopping early at a robot that is waiting on a choice. */
    private Map<Robot, Card> applyProgrammingCards(Context context, int registerNumber) {
        RoundResolution round = context.round();
        Map<Robot, Card> played = new LinkedHashMap<>();
        for (Robot robot = round.getCurrentRobot(); robot != null; robot = round.getCurrentRobot()) {
            Card card = round.hasRebooted(robot) ? null : round.getCardAt(robot, registerNumber);
            if (card instanceof Worm) {
                activateWorm(context, robot, registerNumber);
            } else if (card != null && card.isDamage()) {
                resolveDamageCard(context, robot, registerNumber, card);
            } else if (card instanceof Again && round.followsTrojanHorse(robot)) {
                playTopCardInsteadOfAgain(context, robot);
            }
            if (round.isWaitingForCardChoice(robot)) break;
            if (card != null) {
                Card effective = round.getEffectiveCard(robot, card);
                if (effective != null) {
                    applyCard(context, robot, effective);
                }
                played.put(robot, card);
            }
            round.finishRobotTurn();
        }
        return played;
    }

    /**
     * The SPAM or Trojan Horse in the register is removed from the deck and the top card of the deck takes its place
     * (once per register). A Trojan Horse also gives its player 2 SPAM first. Damage cards drawn as the replacement are
     * handled the same way, until a card that is not damage is played; a Worm drawn that way reboots the robot.
     */
    private void resolveDamageCard(Context context, Robot robot, int registerNumber, Card card) {
        RoundResolution round = context.round();
        if (round.hasResolvedDamageCard(robot)) return;
        PlayerMat.DamageReplacement result;
        if (card instanceof TrojanHorse) {
            round.markTrojanHorse(robot);
            result = context.decks().activateTrojanHorse(robot, registerNumber);
        } else {
            result = context.decks().activateDamageCard(robot, registerNumber);
        }
        settleReplacement(context, robot, result);
    }

    /** An Again right after a Trojan Horse does not repeat it: the top card of the deck is played instead (once per register). */
    private void playTopCardInsteadOfAgain(Context context, Robot robot) {
        RoundResolution round = context.round();
        if (round.hasResolvedDamageCard(robot)) return;
        round.markDeckCardInstead(robot);
        settleReplacement(context, robot, context.decks().playTopCard(robot));
    }

    /**
     * Records what replaced the card, and the SPAM taken on the way. A replacement Again that also follows a Trojan
     * Horse plays the top card of the deck in its turn, and a Worm reboots the robot.
     */
    private void settleReplacement(Context context, Robot robot, PlayerMat.DamageReplacement result) {
        RoundResolution round = context.round();
        int spamTaken = result.spamTaken();
        while (result.played() instanceof Again && round.followsTrojanHorse(robot)) {
            result = context.decks().playTopCard(robot);
            spamTaken += result.spamTaken();
        }
        if (spamTaken > 0) round.recordDamage(robot, spamTaken);
        round.setReplacement(robot, result.played());
        if (result.played() instanceof Worm) {
            reboot(context, robot, robot.getPosition(), null);
        }
    }

    /**
     * The Worm in the register is removed from the deck and the robot reboots at once, where it stands. Nothing
     * replaces the Worm: the reboot discards the registers that have not activated.
     */
    private void activateWorm(Context context, Robot robot, int registerNumber) {
        context.decks().activateWorm(robot, registerNumber);
        reboot(context, robot, robot.getPosition(), null);
    }

    private void applyCard(Context context, Robot robot, Card card) {
        switch (card) {
            case Move move -> moveRobot(context, robot, robot.getDirection(), move.distance());
            case BackUp backUp -> moveRobot(context, robot, robot.getDirection().getOppositeDirection(), 1);
            case Turn turn -> robot.faceTowards(turn.applyTo(robot.getDirection()));
            default -> {
                // Power up does nothing yet; Again and the routines were resolved to the card they stand for.
            }
        }
    }

    /** Moves one tile at a time; once blocked, or once it falls, the remaining spaces are lost. */
    private void moveRobot(Context context, Robot robot, Direction direction, int spaces) {
        for (int i = 0; i < spaces; i++) {
            if (pushRobot(context, robot, direction) != StepResult.MOVED) return;
        }
    }

    /**
     * Moves a robot one tile, pushing any robot in the way (which may push the next one, and so on).
     * If the robot, or anything it pushes, would hit a wall or the antenna, nothing moves and BLOCKED is
     * returned. A robot that steps off the map or onto a pit reboots instead (FELL), and so does a robot
     * that is pushed there.
     */
    private StepResult pushRobot(Context context, Robot robot, Direction direction) {
        GameMap map = context.map();
        Position from = robot.getPosition();
        if (map.isBlocked(from, direction)) return StepResult.BLOCKED;

        Position target = from.moveIn(direction, 1);
        Robot blocker = context.findRobotAt(target, robot);
        if (blocker != null) {
            if (pushRobot(context, blocker, direction) == StepResult.BLOCKED) return StepResult.BLOCKED;
            // A pushed robot that fell may have rebooted right onto this tile.
            if (context.findRobotAt(target, robot) != null) return StepResult.BLOCKED;
        }

        if (map.isFallPosition(target)) {
            reboot(context, robot, from, target);
            return StepResult.FELL;
        }
        robot.moveTo(target);
        return StepResult.MOVED;
    }

    // rebooting

    /**
     * The robot reboots from {@code fellFrom}: its player takes 2 SPAM cards and discards the registers that
     * have not activated, the robot goes to the reboot token of the board it came from (or its start space
     * if there is none), and takes no further turns this round. A reboot token fixes the facing; otherwise its
     * player chooses it. {@code fellInto} is the pit or off-map space the robot fell into, or null when it did not
     * fall (a Worm reboots it where it stands, so {@code fellFrom} is its own position).
     */
    private void reboot(Context context, Robot robot, Position fellFrom, Position fellInto) {
        RoundResolution round = context.round();
        int firstUnactivated = round.getFirstUnactivatedRegister(robot);

        GameMap map = context.map();
        Position token = map.findRebootPositionFor(fellFrom).orElse(null);
        Position target = token != null ? token : robot.getStartPosition();
        // A reboot token has a direction: the robot faces the way its arrow points. Only a robot that goes back to its
        // start space (no token to land on) lets its player choose the facing.
        boolean fixedFacing = token != null;
        round.markRebooted(robot, fellInto, !fixedFacing);

        context.decks().takeDamage(robot, REBOOT_DAMAGE);
        round.recordDamage(robot, REBOOT_DAMAGE);
        context.decks().discardRegistersFrom(robot, firstUnactivated);

        // On its way to the token the robot no longer blocks the tile it fell from.
        robot.moveTo(OFF_MAP);
        try {
            Robot occupant = context.findRobotAt(target, robot);
            if (occupant != null) {
                Direction arrow = token == null ? null : map.findRebootDirectionAt(token);
                if (arrow != null && canPushAway(context, occupant, arrow)) {
                    pushAway(context, occupant, arrow);
                } else {
                    moveToFreeSpawn(context, occupant, target);
                }
            }
        } finally {
            robot.moveTo(target);
            if (fixedFacing) robot.faceTowards(map.findRebootDirectionAt(token));
        }
    }

    /** Whether {@code robot} (and any robot behind it) can be pushed one tile without a wall, pit or the map edge in the way. */
    private boolean canPushAway(Context context, Robot robot, Direction direction) {
        GameMap map = context.map();
        Position from = robot.getPosition();
        if (map.isBlocked(from, direction)) return false;
        Position to = from.moveIn(direction, 1);
        if (map.isFallPosition(to)) return false;
        Robot next = context.findRobotAt(to, robot);
        return next == null || canPushAway(context, next, direction);
    }

    private void pushAway(Context context, Robot robot, Direction direction) {
        Position to = robot.getPosition().moveIn(direction, 1);
        Robot next = context.findRobotAt(to, robot);
        if (next != null) pushAway(context, next, direction);
        robot.moveTo(to);
    }

    /** The occupant goes to its own start space, or to another free start space if that is taken. */
    private void moveToFreeSpawn(Context context, Robot occupant, Position reserved) {
        List<Position> candidates = new ArrayList<>();
        candidates.add(occupant.getStartPosition());
        candidates.addAll(context.map().getSpawnPositions());
        for (Position spawn : candidates) {
            if (!spawn.equals(reserved) && context.findRobotAt(spawn, occupant) == null) {
                occupant.moveTo(spawn);
                return;
            }
        }
        throw new IllegalStateException("No free start space to move robot " + occupant.getPlayerId() + " to.");
    }

    // lasers

    /**
     * Every board laser fires in the direction it faces. Its beam stops at the first robot, a wall or the
     * priority antenna; that robot's player takes one SPAM card per beam. Robots behind it are not hit.
     */
    private void fireBoardLasers(Context context) {
        Map<Robot, Integer> damage = new LinkedHashMap<>();
        for (Position laserPosition : context.map().getLaserPositions()) {
            Laser laser = context.map().findLaserAt(laserPosition);
            BeamEnd end = followBeam(context, laserPosition, laser.direction());
            Robot hit = end.robot();
            context.round().recordBeam(new LaserBeam(laserPosition.x(), laserPosition.y(), laser.direction(),
                    end.position().x(), end.position().y(), laser.beams(), hit == null ? null : hit.getPlayerId()));
            if (hit != null) damage.merge(hit, laser.beams(), Integer::sum);
        }
        damage.forEach((robot, cards) -> {
            context.decks().takeDamage(robot, cards);
            context.round().recordDamage(robot, cards);
        });
    }

    /**
     * Every robot that has not rebooted this round fires a laser in the direction it faces, all at the same time.
     * The beam starts at the edge of the shooter's own tile (so a wall on that side blocks it) and has no range limit.
     * It hits the first robot in its way, an adjacent one included, and is stopped by walls, the antenna and the map
     * edge. Each hit gives that robot's player one SPAM card. A robot that rebooted does not fire but can be hit.
     */
    private void fireRobotLasers(Context context) {
        Map<Robot, Integer> damage = new LinkedHashMap<>();
        for (Robot shooter : context.robots()) {
            if (context.round().hasRebooted(shooter)) continue;
            Position start = shooter.getPosition();
            Direction direction = shooter.getDirection();
            BeamEnd end = followRobotBeam(context, shooter, direction);
            Robot hit = end.robot();
            context.round().recordBeam(new LaserBeam(start.x(), start.y(), direction, end.position().x(), end.position().y(),
                    1, hit == null ? null : hit.getPlayerId(), shooter.getPlayerId()));
            if (hit != null) damage.merge(hit, 1, Integer::sum);
        }
        damage.forEach((robot, cards) -> {
            context.decks().takeDamage(robot, cards);
            context.round().recordDamage(robot, cards);
        });
    }

    /** Leaves the shooter's own tile (unless a wall is in the way) and follows the beam until something stops it. */
    private BeamEnd followRobotBeam(Context context, Robot shooter, Direction direction) {
        Position position = shooter.getPosition();
        while (true) {
            if (context.map().isBlocked(position, direction)) return new BeamEnd(position, null);
            Position next = position.moveIn(direction, 1);
            if (!context.map().isOnMap(next)) return new BeamEnd(position, null);
            Robot robot = context.findRobotAt(next, shooter);
            if (robot != null) return new BeamEnd(next, robot);
            position = next;
        }
    }

    /** Where a beam stopped, and the robot it hit there (null if a wall, the antenna or the map edge stopped it). */
    private record BeamEnd(Position position, Robot robot) {}

    /** The beam starts on the laser's own tile and travels until something stops it. */
    private BeamEnd followBeam(Context context, Position start, Direction direction) {
        Position position = start;
        while (true) {
            Robot robot = context.findRobotAt(position, null);
            if (robot != null) return new BeamEnd(position, robot);
            if (context.map().isBlocked(position, direction)) return new BeamEnd(position, null);
            Position next = position.moveIn(direction, 1);
            if (!context.map().isOnMap(next)) return new BeamEnd(position, null);
            position = next;
        }
    }

    // conveyors

    /**
     * Express step: blue belts move robots one tile. Regular step: every belt, blue and green, moves
     * robots one tile, as in the official rules (so blue belts move a robot two tiles per register in total).
     */
    private void moveOnBelts(Context context, boolean expressOnly) {
        GameMap map = context.map();
        Map<Robot, Position> moves = new LinkedHashMap<>();
        Map<Robot, Direction> travel = new HashMap<>();
        for (Robot robot : context.robots()) {
            Conveyor belt = map.findConveyorAt(robot.getPosition());
            if (belt == null || (expressOnly && !belt.isExpress())) continue;
            if (map.isBlocked(robot.getPosition(), belt.direction())) continue; // wall or antenna
            moves.put(robot, robot.getPosition().moveIn(belt.direction(), 1));
            travel.put(robot, belt.direction());
        }
        for (Robot robot : applyMoves(context, moves)) {
            // A robot carried onto a belt that bends is turned with it.
            Conveyor landed = map.findConveyorAt(robot.getPosition());
            if (landed == null) continue;
            Direction moved = travel.get(robot);
            if (landed.direction() == moved.rotateRight()) robot.turnRight();
            else if (landed.direction() == moved.rotateLeft()) robot.turnLeft();
        }
    }

    // push panels

    private void applyPushPanels(Context context, int registerNumber) {
        GameMap map = context.map();
        Map<Robot, Position> moves = new LinkedHashMap<>();
        for (Robot robot : context.robots()) {
            PushPanel panel = map.findPushPanelAt(robot.getPosition());
            if (panel == null || !panel.isActiveIn(registerNumber)) continue;
            if (map.isBlocked(robot.getPosition(), panel.direction())) continue; // wall or antenna
            moves.put(robot, robot.getPosition().moveIn(panel.direction(), 1));
        }
        applyMoves(context, moves);
    }

    // gears
    private void applyGears(Context context) {
        for (Robot robot : context.robots()) {
            GearRotation gear = context.map().findGearAt(robot.getPosition());
            if (gear == null) continue;
            if (gear == GearRotation.CLOCKWISE) {
                robot.turnRight();
            } else {
                robot.turnLeft();
            }
        }
    }

    /**
     * Applies simultaneous one-tile moves (belts, panels). A move is cancelled
     * when two robots target the same tile, when the target holds a robot that is
     * not moving, or when two robots would swap places. Repeats until nothing
     * changes (cancelling one move can block another). Robots whose move ends off the
     * map or on a pit fall and reboot once the others have moved. Returns the robots that landed on the map.
     */
    private List<Robot> applyMoves(Context context, Map<Robot, Position> moves) {
        boolean changed = true;
        while (changed) {
            changed = false;

            Map<Position, List<Robot>> byTarget = new HashMap<>();
            moves.forEach((robot, target) -> byTarget.computeIfAbsent(target, targetPosition -> new ArrayList<>()).add(robot));
            for (List<Robot> group : byTarget.values()) {
                if (group.size() > 1) {
                    group.forEach(moves::remove);
                    changed = true;
                }
            }

            for (Robot robot : new ArrayList<>(moves.keySet())) {
                Position target = moves.get(robot);
                Robot other = context.findRobotAt(target, robot);
                if (other == null) continue;
                Position otherTarget = moves.get(other);
                if (otherTarget == null || otherTarget.equals(robot.getPosition())) {
                    moves.remove(robot);
                    changed = true;
                }
            }
        }
        List<Robot> landed = new ArrayList<>();
        Map<Robot, Position> falling = new LinkedHashMap<>();
        moves.forEach((robot, target) -> {
            if (context.map().isFallPosition(target)) {
                falling.put(robot, robot.getPosition());
            } else {
                landed.add(robot);
            }
        });
        landed.forEach(robot -> robot.moveTo(moves.get(robot)));
        falling.forEach((robot, fellFrom) -> reboot(context, robot, fellFrom, moves.get(robot)));
        return landed;
    }
}
