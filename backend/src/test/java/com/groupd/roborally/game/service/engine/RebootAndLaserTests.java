package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.Laser;
import com.groupd.roborally.game.model.PlayerDecks;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.RebootToken;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.RoundResolution;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.model.Walls;
import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.model.PlacedBoard;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Falling, rebooting and board lasers, without Spring or a game session. */
class RebootAndLaserTests {

    /** Remembers what the rules asked of the players' mats. */
    private static final class RecordingDecks implements PlayerDecks {
        final List<String> damage = new ArrayList<>();
        final List<String> discards = new ArrayList<>();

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
            discards.add(robot.getPlayerId() + ":" + firstRegister);
        }
    }

    private final MovementResolver resolver = new MovementResolver();

    private static Robot robotAt(String id, Position start, Direction facing) {
        return new Robot(id, start, facing);
    }

    private static List<Card> program(Card... cards) {
        List<Card> list = new ArrayList<>(Arrays.asList(cards));
        while (list.size() < 5) list.add(Card.POWER_UP);
        return list;
    }

    private static Map<Robot, List<Card>> programs(Object... robotsAndPrograms) {
        Map<Robot, List<Card>> map = new LinkedHashMap<>();
        for (int i = 0; i < robotsAndPrograms.length; i += 2) {
            @SuppressWarnings("unchecked")
            List<Card> cards = (List<Card>) robotsAndPrograms[i + 1];
            map.put((Robot) robotsAndPrograms[i], cards);
        }
        return map;
    }

    private static GameMap openBoard(int width, int height, Tile... tiles) {
        return new GameMap(width, height, List.of(tiles), List.of(new Position(0, 0), new Position(1, 0), new Position(2, 0)));
    }

    private RoundResolution advance(GameMap map, Map<Robot, List<Card>> programs, PlayerDecks decks) {
        RoundResolution round = new RoundResolution(programs);
        resolver.advance(map, round, decks, null, () -> true);
        return round;
    }

    // ---- pits and the map edge ----

    @Test
    void aRobotThatMovesIntoAPitStopsThereAndReboots() {
        Robot a = robotAt("a", new Position(0, 2), Direction.EAST);
        a.moveTo(new Position(2, 2));
        RecordingDecks decks = new RecordingDecks();

        RoundResolution round = advance(openBoard(8, 5, Tile.createPit(4, 2)),
                programs(a, program(Card.MOVE_3, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1)), decks);

        assertEquals(new Position(0, 2), a.getPosition()); // its start space: the map has no reboot token
        assertTrue(round.hasRebooted(a));
        assertEquals(List.of("a:2"), decks.damage);
        assertEquals(List.of("a:2"), decks.discards); // register 1 was just played, 2..5 are discarded
        assertTrue(round.hasPendingRebootChoice());
        assertFalse(round.isFinished());
    }

    @Test
    void aRobotThatLeavesTheMapEdgeReboots() {
        Robot a = robotAt("a", new Position(3, 1), Direction.WEST);
        a.moveTo(new Position(0, 1));
        RecordingDecks decks = new RecordingDecks();

        RoundResolution round = advance(openBoard(5, 3), programs(a, program(Card.MOVE_1)), decks);

        assertEquals(new Position(3, 1), a.getPosition());
        assertTrue(round.hasRebooted(a));
        assertEquals(List.of("a:2"), decks.damage);
    }

    @Test
    void theRoundWaitsForTheFacingAndThenTheRebootedRobotTakesNoFurtherActions() {
        Robot a = robotAt("a", new Position(0, 2), Direction.EAST);
        a.moveTo(new Position(3, 2));
        RecordingDecks decks = new RecordingDecks();
        Map<Robot, List<Card>> programs = programs(a, program(Card.MOVE_1, Card.MOVE_1, Card.TURN_LEFT, Card.MOVE_1, Card.MOVE_1));
        GameMap map = openBoard(8, 5, Tile.createPit(4, 2));
        RoundResolution round = new RoundResolution(programs);
        List<Integer> registersReported = new ArrayList<>();

        resolver.advance(map, round, decks, (register, phase, cards) -> {
            if (phase == ActivationStep.CARD) registersReported.add(register);
        }, () -> true);
        assertEquals(1, round.getNextRegister()); // paused right after register 1's card step
        assertEquals(List.of(a), round.getPlayersAwaitingChoice());

        round.chooseRebootDirection(a, Direction.NORTH);
        resolver.advance(map, round, decks, (register, phase, cards) -> {
            if (phase == ActivationStep.CARD) registersReported.add(register);
        }, () -> true);

        assertTrue(round.isFinished());
        assertEquals(Direction.NORTH, a.getDirection()); // registers 2..5 did not turn or move it
        assertEquals(new Position(0, 2), a.getPosition());
        assertEquals(List.of(1, 2, 3, 4, 5), registersReported);
    }

    @Test
    void aRobotPushedIntoAPitReboots() {
        Robot a = robotAt("a", new Position(0, 0), Direction.EAST);
        a.moveTo(new Position(1, 2));
        Robot b = robotAt("b", new Position(0, 1), Direction.EAST);
        b.moveTo(new Position(2, 2));
        RecordingDecks decks = new RecordingDecks();

        RoundResolution round = advance(openBoard(8, 5, Tile.createPit(3, 2)),
                programs(a, program(Card.MOVE_1), b, program()), decks);

        assertEquals(new Position(2, 2), a.getPosition()); // a moved into b's old space
        assertTrue(round.hasRebooted(b));
        assertFalse(round.hasRebooted(a));
        assertEquals(List.of("b:2"), decks.damage);
        assertEquals(new Position(0, 1), b.getPosition());
    }

    @Test
    void aBeltCanCarryARobotOffTheMapAndAPanelCanPushItIntoAPit() {
        Robot onBelt = robotAt("belt", new Position(0, 0), Direction.EAST);
        onBelt.moveTo(new Position(2, 0));
        Robot onPanel = robotAt("panel", new Position(0, 4), Direction.EAST);
        onPanel.moveTo(new Position(1, 2));
        RecordingDecks decks = new RecordingDecks();
        GameMap map = openBoard(3, 5,
                Tile.createConveyorTile(2, 0, new com.groupd.roborally.game.model.Conveyor(Direction.EAST)),
                Tile.createPushPanelTile(1, 2, new com.groupd.roborally.game.model.PushPanel(Direction.SOUTH, List.of(1))),
                Tile.createPit(1, 3));

        RoundResolution round = advance(map, programs(onBelt, program(), onPanel, program()), decks);
        assertTrue(round.hasRebooted(onBelt)); // the round waits for its facing before the push panel step
        assertFalse(round.hasRebooted(onPanel));
        round.chooseRebootDirection(onBelt, Direction.EAST);
        resolver.advance(map, round, decks, null, () -> true);

        assertTrue(round.hasRebooted(onPanel));
        assertEquals(List.of("belt:2", "panel:2"), decks.damage.stream().sorted().toList());
    }

    @Test
    void wallsStillStopRobotsAtTheEdge() {
        Robot a = robotAt("a", new Position(0, 1), Direction.WEST);
        RecordingDecks decks = new RecordingDecks();

        RoundResolution round = advance(openBoard(5, 3, Tile.createWithWalls(0, 1, new Walls(false, false, false, true))),
                programs(a, program(Card.MOVE_1)), decks);

        assertEquals(new Position(0, 1), a.getPosition());
        assertFalse(round.hasRebooted(a));
        assertTrue(decks.damage.isEmpty());
    }

    // ---- reboot tokens ----

    private static Tile token(int x, int y, Direction arrow, Walls walls) {
        return new Tile(x, y, false, walls, false, false, null, null, null, null, null, null, new RebootToken(arrow));
    }

    /** A start board (3 wide, antenna and two start spaces) with one game board to its right: tokens, pits and walls as given. */
    private static GameMap courseWith(Tile... gameBoardTiles) {
        List<Tile> startTiles = List.of(Tile.createAntenna(2, 5), Tile.createSpawnPoint(0, 3), Tile.createSpawnPoint(0, 6));
        PlacedBoard start = new PlacedBoard("start", BoardKind.START, 0, 0, 0, startTiles);
        PlacedBoard game = new PlacedBoard("g1", BoardKind.GAME, 3, 0, 0, List.of(gameBoardTiles));
        return GameMap.createFromLayout(new MapLayout("test", "Test", List.of(start, game)));
    }

    /** Like courseWith, with extra tiles on the start board. */
    private static GameMap courseWithStartTiles(List<Tile> extraStartTiles, Tile... gameBoardTiles) {
        List<Tile> startTiles = new ArrayList<>(List.of(Tile.createAntenna(2, 5), Tile.createSpawnPoint(0, 3), Tile.createSpawnPoint(0, 6)));
        startTiles.addAll(extraStartTiles);
        PlacedBoard start = new PlacedBoard("start", BoardKind.START, 0, 0, 0, startTiles);
        PlacedBoard game = new PlacedBoard("g1", BoardKind.GAME, 3, 0, 0, List.of(gameBoardTiles));
        return GameMap.createFromLayout(new MapLayout("test", "Test", List.of(start, game)));
    }

    @Test
    void aTokenOnTheStartBoardIsUsedInsteadOfTheStartSpace() {
        GameMap map = courseWithStartTiles(List.of(token(1, 1, Direction.EAST, null)));
        Robot a = robotAt("a", new Position(0, 6), Direction.NORTH);
        a.moveTo(new Position(1, 0));

        RoundResolution round = advance(map, programs(a, program(Card.MOVE_1)), new RecordingDecks());

        assertTrue(round.hasRebooted(a));
        assertEquals(new Position(1, 1), a.getPosition());
        assertEquals(Direction.EAST, a.getDirection()); // the token sets the facing
        assertFalse(round.hasPendingRebootChoice());
    }

    @Test
    void withSeveralTokensOnABoardTheNearestOneIsUsed() {
        // game board tokens at map (3,0) and (11,8); the pit at map (7,2) is much closer to the first
        GameMap map = courseWith(token(0, 0, Direction.SOUTH, null), token(8, 8, Direction.NORTH, null), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));

        advance(map, programs(a, program(Card.MOVE_1)), new RecordingDecks());

        assertEquals(new Position(3, 0), a.getPosition());
    }

    @Test
    void aTokenOnTheStartBoardIsWhereEveryRobotReboots_noMatterWhichBoardItFellFrom() {
        // special rule: the course's reboot token is on the start board; the pit is on the game board
        GameMap map = courseWithStartTiles(List.of(token(1, 1, Direction.NORTH, null)), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 6), Direction.EAST);
        a.moveTo(new Position(6, 2));
        RecordingDecks decks = new RecordingDecks();

        RoundResolution round = advance(map, programs(a, program(Card.MOVE_1, Card.MOVE_1, Card.TURN_LEFT)), decks);

        assertTrue(round.hasRebooted(a));
        assertEquals(new Position(1, 1), a.getPosition());
        assertEquals(Direction.NORTH, a.getDirection());
        assertEquals(List.of("a:2"), decks.damage);
        assertFalse(round.hasPendingRebootChoice()); // nothing to choose: the round just carried on
        assertTrue(round.isFinished());
        assertEquals(new Position(1, 1), a.getPosition()); // and the robot took no further turns
    }

    @Test
    void theStartBoardTokenBeatsTokensOnTheGameBoards() {
        GameMap map = courseWithStartTiles(List.of(token(1, 1, Direction.EAST, null)),
                token(2, 2, Direction.SOUTH, null), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 6), Direction.EAST);
        a.moveTo(new Position(6, 2));

        advance(map, programs(a, program(Card.MOVE_1)), new RecordingDecks());

        assertEquals(new Position(1, 1), a.getPosition());
    }

    @Test
    void aRobotSittingOnTheStartBoardTokenIsPushedAlongItsArrow() {
        GameMap map = courseWithStartTiles(List.of(token(1, 1, Direction.EAST, null)), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 6), Direction.EAST);
        a.moveTo(new Position(6, 2));
        Robot b = robotAt("b", new Position(0, 3), Direction.NORTH);
        b.moveTo(new Position(1, 1));

        advance(map, programs(a, program(Card.MOVE_1), b, program()), new RecordingDecks());

        assertEquals(new Position(1, 1), a.getPosition());
        assertEquals(new Position(2, 1), b.getPosition());
        assertEquals(Direction.NORTH, b.getDirection()); // the pushed robot keeps its facing
    }

    @Test
    void aTokenOnAGameBoardSetsTheFacingToo() {
        GameMap map = courseWith(token(2, 2, Direction.NORTH, null), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));

        RoundResolution round = advance(map, programs(a, program(Card.MOVE_1, Card.TURN_LEFT)), new RecordingDecks());

        assertEquals(new Position(5, 2), a.getPosition());
        assertEquals(Direction.NORTH, a.getDirection()); // the token's arrow, not the way the robot was facing
        assertFalse(round.hasPendingRebootChoice());
        assertTrue(round.isFinished());
    }

    @Test
    void withoutATokenTheRobotGoesBackToItsStartSpaceAndItsPlayerChoosesTheFacing() {
        GameMap map = courseWith(Tile.createPit(4, 2)); // no token on any board
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));

        RoundResolution round = advance(map, programs(a, program(Card.MOVE_1)), new RecordingDecks());

        assertEquals(new Position(0, 3), a.getPosition());
        assertEquals(Direction.EAST, a.getDirection()); // unchanged until the player chooses
        assertTrue(round.hasPendingRebootChoice());
    }

    @Test
    void theReplayEventsSayWhereTheRobotFell() {
        GameMap map = courseWith(token(2, 2, Direction.EAST, null), Tile.createPit(4, 2)); // pit at map (7,2)
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));
        RoundResolution round = new RoundResolution(programs(a, program(Card.MOVE_1)));
        List<RoundResolution.StepEvents> events = new ArrayList<>();

        resolver.advance(map, round, new RecordingDecks(), (register, phase, cards) -> events.add(round.drainStepEvents()), () -> true);

        assertEquals(new Position(7, 2), events.get(0).rebooted().get(a));
    }

    @Test
    void theReplayEventsSayHowFarEachBeamReached() {
        GameMap map = openBoard(8, 3,
                laser(0, 1, Direction.EAST, 2, null),
                Tile.createWithWalls(6, 1, new Walls(false, true, false, false)));
        Robot hit = robotAt("hit", new Position(3, 1), Direction.NORTH);
        Robot other = robotAt("other", new Position(5, 0), Direction.NORTH);
        RoundResolution round = new RoundResolution(programs(hit, program(), other, program()));
        List<com.groupd.roborally.game.model.LaserBeam> beams = new ArrayList<>();

        resolver.advance(map, round, new RecordingDecks(), (register, phase, cards) -> {
            var step = round.drainStepEvents();
            if (phase == ActivationStep.BOARD_LASER && register == 1) beams.addAll(step.beams());
        }, () -> true);

        assertEquals(List.of(new com.groupd.roborally.game.model.LaserBeam(0, 1, Direction.EAST, 3, 1, 2, "hit")), beams);
    }

    @Test
    void aBeamThatHitsNobodyStillSaysWhereItStopped() {
        GameMap map = openBoard(8, 3, laser(0, 1, Direction.EAST, 1, null),
                Tile.createWithWalls(4, 1, new Walls(false, true, false, false)));
        Robot robot = robotAt("a", new Position(7, 2), Direction.NORTH);
        RoundResolution round = new RoundResolution(programs(robot, program()));
        List<com.groupd.roborally.game.model.LaserBeam> beams = new ArrayList<>();

        resolver.advance(map, round, new RecordingDecks(), (register, phase, cards) -> {
            var step = round.drainStepEvents();
            if (phase == ActivationStep.BOARD_LASER && register == 1) beams.addAll(step.beams());
        }, () -> true);

        assertEquals(List.of(new com.groupd.roborally.game.model.LaserBeam(0, 1, Direction.EAST, 4, 1, 1, null)), beams);
    }

    @Test
    void aRobotRebootsOnTheTokenOfTheBoardItFellFrom() {
        // game board tile (2,2) is map (5,2); the pit at local (4,2) is map (7,2)
        GameMap map = courseWith(token(2, 2, Direction.EAST, null), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));
        RecordingDecks decks = new RecordingDecks();

        RoundResolution round = advance(map, programs(a, program(Card.MOVE_1)), decks);

        assertEquals(new Position(5, 2), a.getPosition());
        assertTrue(round.hasRebooted(a));
    }

    @Test
    void aRobotOnTheTokenIsPushedOneSpaceInTheDirectionOfTheArrow() {
        GameMap map = courseWith(token(2, 2, Direction.EAST, null), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));
        Robot b = robotAt("b", new Position(0, 6), Direction.EAST);
        b.moveTo(new Position(5, 2)); // on the token
        RecordingDecks decks = new RecordingDecks();

        advance(map, programs(a, program(Card.MOVE_1), b, program()), decks);

        assertEquals(new Position(5, 2), a.getPosition());
        assertEquals(new Position(6, 2), b.getPosition());
    }

    @Test
    void ifThePushIsBlockedByAWallTheOccupantGoesToItsOwnStartSpace() {
        Walls wallEastOfToken = new Walls(false, true, false, false);
        GameMap map = courseWith(token(2, 2, Direction.EAST, wallEastOfToken), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));
        Robot b = robotAt("b", new Position(0, 6), Direction.EAST);
        b.moveTo(new Position(5, 2));
        RecordingDecks decks = new RecordingDecks();

        advance(map, programs(a, program(Card.MOVE_1), b, program()), decks);

        assertEquals(new Position(5, 2), a.getPosition());
        assertEquals(new Position(0, 6), b.getPosition());
    }

    @Test
    void ifTheOccupantsStartSpaceIsTakenItGoesToAnotherFreeStartSpace() {
        Walls wallEastOfToken = new Walls(false, true, false, false);
        GameMap map = courseWith(token(2, 2, Direction.EAST, wallEastOfToken), Tile.createPit(4, 2));
        Robot a = robotAt("a", new Position(0, 3), Direction.EAST);
        a.moveTo(new Position(6, 2));
        Robot b = robotAt("b", new Position(0, 6), Direction.EAST);
        b.moveTo(new Position(5, 2));
        Robot c = robotAt("c", new Position(0, 6), Direction.EAST); // sits on b's start space
        RecordingDecks decks = new RecordingDecks();

        advance(map, programs(a, program(Card.MOVE_1), b, program(), c, program()), decks);

        assertEquals(new Position(5, 2), a.getPosition());
        assertEquals(new Position(0, 3), b.getPosition()); // the other start space
        assertEquals(new Position(0, 6), c.getPosition());
    }

    @Test
    void aRobotThatFallsFromTheStartBoardRebootsOnItsStartSpace() {
        GameMap map = courseWith(token(2, 2, Direction.EAST, null));
        Robot a = robotAt("a", new Position(0, 6), Direction.NORTH);
        a.moveTo(new Position(1, 0));
        RecordingDecks decks = new RecordingDecks();

        RoundResolution round = advance(map, programs(a, program(Card.MOVE_1)), decks);

        assertTrue(round.hasRebooted(a));
        assertEquals(new Position(0, 6), a.getPosition());
    }

    @Test
    void theFacingCanBeChosenOnlyForARobotThatRebooted() {
        Robot a = robotAt("a", new Position(0, 0), Direction.EAST);
        RoundResolution round = advance(openBoard(5, 5), programs(a, program()), new RecordingDecks());

        assertThrows(IllegalStateException.class, () -> round.chooseRebootDirection(a, Direction.SOUTH));
    }

    // ---- board lasers ----

    private static Tile laser(int x, int y, Direction facing, int beams, Walls backWall) {
        return Tile.createLaserTile(x, y, backWall, new Laser(facing, beams));
    }

    private static List<String> damageOverARound(GameMap map, Map<Robot, List<Card>> programs) {
        RecordingDecks decks = new RecordingDecks();
        RoundResolution round = new RoundResolution(programs);
        new MovementResolver().advance(map, round, decks, null, () -> true);
        return decks.damage;
    }

    @Test
    void aLaserDamagesTheFirstRobotInItsBeamOncePerRegister() {
        GameMap map = openBoard(8, 3, laser(0, 1, Direction.EAST, 1, new Walls(false, false, false, true)));
        Robot first = robotAt("first", new Position(3, 1), Direction.NORTH);
        Robot behind = robotAt("behind", new Position(5, 1), Direction.NORTH);

        List<String> damage = damageOverARound(map, programs(first, program(), behind, program()));

        assertEquals(List.of("first:1", "first:1", "first:1", "first:1", "first:1"), damage);
    }

    @Test
    void aDoubleLaserDealsTwoDamageCards() {
        GameMap map = openBoard(8, 3, laser(0, 1, Direction.EAST, 2, null));
        Robot robot = robotAt("a", new Position(4, 1), Direction.NORTH);

        List<String> damage = damageOverARound(map, programs(robot, program()));

        assertEquals(5, damage.size());
        assertTrue(damage.stream().allMatch("a:2"::equals));
    }

    @Test
    void aRobotOnTheLasersOwnTileIsHit() {
        GameMap map = openBoard(8, 3, laser(2, 1, Direction.EAST, 1, null));
        Robot robot = robotAt("a", new Position(2, 1), Direction.NORTH);

        assertEquals(5, damageOverARound(map, programs(robot, program())).size());
    }

    @Test
    void aWallStopsTheBeam() {
        GameMap map = openBoard(8, 3,
                laser(0, 1, Direction.EAST, 1, null),
                Tile.createWithWalls(3, 1, new Walls(false, true, false, false)));
        Robot beyondWall = robotAt("a", new Position(6, 1), Direction.NORTH);
        Robot beforeWall = robotAt("b", new Position(3, 1), Direction.NORTH);

        List<String> damage = damageOverARound(map, programs(beyondWall, program(), beforeWall, program()));

        assertTrue(damage.stream().allMatch("b:1"::equals));
        assertEquals(5, damage.size());
    }

    @Test
    void theAntennaStopsTheBeam() {
        GameMap map = new GameMap(8, 3, List.of(laser(0, 1, Direction.EAST, 1, null), Tile.createAntenna(3, 1)), List.of());
        Robot behindAntenna = robotAt("a", new Position(6, 1), Direction.NORTH);

        assertTrue(damageOverARound(map, programs(behindAntenna, program())).isEmpty());
    }

    @Test
    void aBeamThatReachesNobodyDoesNothingAndEachLaserFiresInItsOwnDirection() {
        GameMap map = openBoard(8, 5,
                laser(0, 2, Direction.EAST, 1, null),
                laser(6, 0, Direction.SOUTH, 1, null));
        Robot eastHit = robotAt("east", new Position(4, 2), Direction.NORTH);
        Robot southHit = robotAt("south", new Position(6, 3), Direction.NORTH);
        Robot safe = robotAt("safe", new Position(3, 4), Direction.NORTH);

        List<String> damage = damageOverARound(map, programs(eastHit, program(), southHit, program(), safe, program()));

        assertEquals(5, damage.stream().filter("east:1"::equals).count());
        assertEquals(5, damage.stream().filter("south:1"::equals).count());
        assertEquals(10, damage.size());
    }

    @Test
    void aRobotInTwoBeamsTakesDamageFromBoth() {
        GameMap map = openBoard(8, 5,
                laser(0, 2, Direction.EAST, 1, null),
                laser(4, 0, Direction.SOUTH, 2, null));
        Robot robot = robotAt("a", new Position(4, 2), Direction.NORTH);

        List<String> damage = damageOverARound(map, programs(robot, program()));

        // both beams hit in the same step: one single, one double = 3 damage cards per register
        assertEquals(5, damage.size());
        assertTrue(damage.stream().allMatch("a:3"::equals));
    }
}
