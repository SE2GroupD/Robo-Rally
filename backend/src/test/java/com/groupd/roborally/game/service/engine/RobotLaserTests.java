package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.Laser;
import com.groupd.roborally.game.model.LaserBeam;
import com.groupd.roborally.game.model.PlayerDecks;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.RoundResolution;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.model.Walls;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Every robot fires a laser in the direction it faces after each register. */
class RobotLaserTests {

    /** Remembers the damage cards handed out, in order. */
    private static final class RecordingDecks implements PlayerDecks {
        final List<String> damage = new ArrayList<>();

        @Override
        public PlayerMat.DamageReplacement activateDamageCard(Robot robot, int registerNumber) {
            return new PlayerMat.DamageReplacement(null, 1);
        }

        @Override
        public void takeDamage(Robot robot, int count) {
            damage.add(robot.getPlayerId() + ":" + count);
        }

        @Override
        public void discardRegistersFrom(Robot robot, int firstRegister) {
            // not needed here
        }

        long hits(String playerId) {
            return damage.stream().filter(entry -> entry.equals(playerId + ":1")).count();
        }
    }

    private final MovementResolver resolver = new MovementResolver();

    private static Robot robot(String id, int x, int y, Direction facing) {
        return new Robot(id, new Position(x, y), facing);
    }

    private static Map<Robot, List<Card>> idle(Robot... robots) {
        Map<Robot, List<Card>> programs = new LinkedHashMap<>();
        for (Robot robot : robots) {
            programs.put(robot, Arrays.asList(Card.POWER_UP, Card.POWER_UP, Card.POWER_UP, Card.POWER_UP, Card.POWER_UP));
        }
        return programs;
    }

    private static GameMap board(Tile... tiles) {
        return new GameMap(10, 6, List.of(tiles), List.of());
    }

    private RoundResolution play(GameMap map, Map<Robot, List<Card>> programs, RecordingDecks decks) {
        RoundResolution round = new RoundResolution(programs);
        resolver.advance(map, round, decks, null, () -> true);
        return round;
    }

    /** The beams reported by the robot laser step of register 1. */
    private List<LaserBeam> firstRegisterBeams(GameMap map, Map<Robot, List<Card>> programs) {
        RoundResolution round = new RoundResolution(programs);
        List<LaserBeam> beams = new ArrayList<>();
        resolver.advance(map, round, new RecordingDecks(), (register, phase, cards) -> {
            var events = round.drainStepEvents();
            if (phase == ActivationStep.ROBOT_LASER && register == 1) beams.addAll(events.beams());
        }, () -> true);
        return beams;
    }

    @Test
    void aRobotHitsTheFirstRobotInFrontOfItEveryRegister() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);
        Robot target = robot("target", 6, 2, Direction.NORTH); // faces away, so it fires at nobody
        RecordingDecks decks = new RecordingDecks();

        play(board(), idle(shooter, target), decks);

        assertEquals(List.of("target:1", "target:1", "target:1", "target:1", "target:1"), decks.damage);
    }

    @Test
    void anAdjacentRobotIsHit() {
        Robot shooter = robot("shooter", 3, 2, Direction.SOUTH);
        Robot target = robot("target", 3, 3, Direction.EAST); // faces along the row, away from the shooter
        RecordingDecks decks = new RecordingDecks();

        play(board(), idle(shooter, target), decks);

        assertEquals(5, decks.hits("target"));
        assertEquals(0, decks.hits("shooter"));
    }

    @Test
    void theLaserHasUnlimitedRange() {
        Robot shooter = robot("shooter", 0, 2, Direction.EAST);
        Robot target = robot("target", 9, 2, Direction.NORTH); // the far end of the board

        RecordingDecks decks = new RecordingDecks();
        play(board(), idle(shooter, target), decks);

        assertEquals(5, decks.hits("target"));
    }

    @Test
    void robotsBehindTheFirstRobotHitAreSafe() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);
        Robot first = robot("first", 3, 2, Direction.NORTH);
        Robot behind = robot("behind", 6, 2, Direction.NORTH);
        RecordingDecks decks = new RecordingDecks();

        play(board(), idle(shooter, first, behind), decks);

        assertEquals(5, decks.hits("first"));
        assertEquals(0, decks.hits("behind"));
    }

    @Test
    void aWallBetweenTheRobotsStopsTheBeam() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);
        Robot target = robot("target", 6, 2, Direction.NORTH);
        RecordingDecks decks = new RecordingDecks();

        play(board(Tile.createWithWalls(4, 2, new Walls(false, true, false, false))), idle(shooter, target), decks);

        assertTrue(decks.damage.isEmpty());
    }

    @Test
    void aWallOnTheShootersOwnTileStopsItToo() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);
        Robot target = robot("target", 2, 2, Direction.NORTH); // right next to it, but the shooter's tile has a wall on that side
        RecordingDecks decks = new RecordingDecks();

        play(board(Tile.createWithWalls(1, 2, new Walls(false, true, false, false))), idle(shooter, target), decks);

        assertTrue(decks.damage.isEmpty());
    }

    @Test
    void aWallOnTheTargetsNearSideStopsTheBeam() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);
        Robot target = robot("target", 2, 2, Direction.NORTH);
        RecordingDecks decks = new RecordingDecks();

        play(board(Tile.createWithWalls(2, 2, new Walls(false, false, false, true))), idle(shooter, target), decks);

        assertTrue(decks.damage.isEmpty());
    }

    @Test
    void thePriorityAntennaStopsTheBeam() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);
        Robot target = robot("target", 6, 2, Direction.NORTH);
        RecordingDecks decks = new RecordingDecks();

        play(board(Tile.createAntenna(4, 2)), idle(shooter, target), decks);

        assertTrue(decks.damage.isEmpty());
    }

    @Test
    void aBeamThatLeavesTheMapHitsNobody() {
        Robot shooter = robot("shooter", 8, 2, Direction.EAST);
        Robot other = robot("other", 3, 4, Direction.NORTH);
        RecordingDecks decks = new RecordingDecks();

        play(board(), idle(shooter, other), decks);

        assertTrue(decks.damage.isEmpty());
    }

    @Test
    void robotsFacingEachOtherBothTakeDamageBecauseAllFireAtOnce() {
        Robot left = robot("left", 2, 2, Direction.EAST);
        Robot right = robot("right", 7, 2, Direction.WEST);
        RecordingDecks decks = new RecordingDecks();

        play(board(), idle(left, right), decks);

        assertEquals(5, decks.hits("left"));
        assertEquals(5, decks.hits("right"));
    }

    @Test
    void aRobotHitByTwoRobotsTakesOneCardForEachHit() {
        Robot a = robot("a", 1, 2, Direction.EAST);
        Robot b = robot("b", 5, 0, Direction.SOUTH);
        Robot target = robot("target", 5, 2, Direction.NORTH); // faces b, so they hit each other too
        RecordingDecks decks = new RecordingDecks();

        play(board(), idle(a, b, target), decks);

        // a and b both hit the target in the same step: one entry with two cards
        assertEquals(5, decks.damage.stream().filter("target:2"::equals).count());
    }

    @Test
    void robotLasersFireAfterBoardLasers() {
        // the board laser hits "victim"; "shooter" hits it afterwards, in the same register
        Robot victim = robot("victim", 3, 2, Direction.NORTH);
        Robot shooter = robot("shooter", 7, 2, Direction.WEST);
        GameMap map = board(Tile.createLaserTile(0, 2, null, new Laser(Direction.EAST, 1)));
        RecordingDecks decks = new RecordingDecks();
        List<ActivationStep> phases = new ArrayList<>();
        RoundResolution round = new RoundResolution(idle(victim, shooter));

        resolver.advance(map, round, decks, (register, phase, cards) -> {
            if (register == 1) phases.add(phase);
        }, () -> true);

        assertEquals(List.of(ActivationStep.CARD, ActivationStep.EXPRESS_BELT, ActivationStep.BELT, ActivationStep.PUSH_PANEL,
                ActivationStep.GEAR, ActivationStep.BOARD_LASER, ActivationStep.ROBOT_LASER), phases);
        assertEquals("victim:1", decks.damage.get(0)); // the board laser
        assertEquals("victim:1", decks.damage.get(1)); // the robot laser
        assertEquals(10, decks.damage.size());
    }

    @Test
    void theReplayTellsWhoShotWhom() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);
        Robot target = robot("target", 6, 2, Direction.NORTH);
        Robot bystander = robot("bystander", 4, 5, Direction.NORTH);

        List<LaserBeam> beams = firstRegisterBeams(board(), idle(shooter, target, bystander));

        assertTrue(beams.contains(new LaserBeam(1, 2, Direction.EAST, 6, 2, 1, "target", "shooter")));
        // every robot fires, also those that hit nobody; the beam ends where it was stopped
        assertTrue(beams.contains(new LaserBeam(4, 5, Direction.NORTH, 4, 0, 1, null, "bystander")));
        assertEquals(3, beams.size());
    }

    @Test
    void aBeamStoppedByAWallEndsOnTheTileBeforeIt() {
        Robot shooter = robot("shooter", 1, 2, Direction.EAST);

        List<LaserBeam> beams = firstRegisterBeams(board(Tile.createWithWalls(4, 2, new Walls(false, true, false, false))), idle(shooter));

        assertEquals(List.of(new LaserBeam(1, 2, Direction.EAST, 4, 2, 1, null, "shooter")), beams);
    }

    @Test
    void aRobotThatRebootedThisRoundDoesNotFireButCanStillBeHit() {
        // "a" falls into the pit in register 1 and reboots on its start space (0,2), still facing east towards "b"
        Robot a = new Robot("a", new Position(0, 2), Direction.EAST);
        a.moveTo(new Position(1, 2));
        Robot b = robot("b", 5, 2, Direction.WEST);
        Map<Robot, List<Card>> programs = idle(a, b);
        programs.put(a, Arrays.asList(Card.MOVE_1, Card.POWER_UP, Card.POWER_UP, Card.POWER_UP, Card.POWER_UP));
        GameMap map = board(Tile.createPit(2, 2));
        RecordingDecks decks = new RecordingDecks();
        RoundResolution round = new RoundResolution(programs);

        resolver.advance(map, round, decks, null, () -> true);
        assertTrue(round.hasRebooted(a));
        round.chooseRebootDirection(a, Direction.EAST); // no token: its player picks the facing
        resolver.advance(map, round, decks, null, () -> true);

        assertTrue(round.isFinished());
        assertEquals(0, decks.hits("b")); // a faces b but does not fire
        assertEquals(5, decks.hits("a")); // b still hits a in every register, a's own reboot cost 2 more
        assertTrue(decks.damage.contains("a:2"));
        assertFalse(decks.damage.contains("b:1"));
    }

    @Test
    void aRobotFiresInTheRegistersBeforeItRebootsAndStopsAfterwards() {
        // "a" stands still in register 1 and hits b, then walks into the pit in register 2 and reboots
        Robot a = robot("a", 1, 2, Direction.EAST);
        Robot b = robot("b", 6, 2, Direction.NORTH);
        Map<Robot, List<Card>> programs = idle(a, b);
        programs.put(a, Arrays.asList(Card.POWER_UP, Card.MOVE_1, Card.POWER_UP, Card.POWER_UP, Card.POWER_UP));
        RecordingDecks decks = new RecordingDecks();
        RoundResolution round = new RoundResolution(programs);

        resolver.advance(board(Tile.createPit(2, 2)), round, decks, null, () -> true);
        assertTrue(round.hasRebooted(a));
        round.chooseRebootDirection(a, Direction.NORTH);
        resolver.advance(board(Tile.createPit(2, 2)), round, decks, null, () -> true);

        // register 1: hit b. register 2: a reboots (2 cards) and its robot laser step is skipped.
        assertEquals(List.of("b:1", "a:2"), decks.damage);
        assertTrue(round.isFinished());
    }
}
