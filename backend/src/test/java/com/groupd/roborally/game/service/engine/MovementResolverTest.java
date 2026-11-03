package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.PushPanel;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Conveyor;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.Walls;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MovementResolverTest {

    record Trace(int register, ActivationStep phase, Map<String, Position> positions) {}

    private final MovementResolver resolver = new MovementResolver();

    private static GameMap createBoard(int width, int height, Tile... tiles) {
        return new GameMap(width, height, List.of(tiles), List.of());
    }

    private static Tile createConveyor(int x, int y, Direction d) {
        return Tile.createConveyorTile(x, y, new Conveyor(d));
    }

    private static Tile createExpressConveyor(int x, int y, Direction d) {
        return Tile.createConveyorTile(x, y, new Conveyor(d, true));
    }

    private static Robot robot(String id, int x, int y, Direction d) {
        return new Robot(id, new Position(x, y), d);
    }

    /** Five registers: the given cards, padded with POWER_UP (which does nothing). */
    private static List<CardType> createProgram(CardType... cards) {
        List<CardType> list = new ArrayList<>(Arrays.asList(cards));
        while (list.size() < 5) list.add(CardType.POWER_UP);
        return list;
    }

    private static Map<Robot, List<CardType>> programs(Robot... robots) {
        Map<Robot, List<CardType>> map = new LinkedHashMap<>();
        for (Robot r : robots) map.put(r, createProgram());
        return map;
    }

    private List<Trace> run(GameMap board, Map<Robot, List<CardType>> programs) {
        List<Trace> traces = new ArrayList<>();
        resolver.resolveRound(board, programs, (n, phase, cards) -> {
            Map<String, Position> positions = new HashMap<>();
            programs.keySet().forEach(r -> positions.put(r.getPlayerId(), r.getPosition()));
            traces.add(new Trace(n, phase, positions));
        });
        return traces;
    }

    private static Position at(List<Trace> traces, int register, ActivationStep phase, String id) {
        return traces.stream()
                .filter(t -> t.register() == register && t.phase() == phase)
                .findFirst().orElseThrow().positions().get(id);
    }

    private static Position pos(int x, int y) {
        return new Position(x, y);
    }

    // ---- belts ----

    @Test
    void verifyRegularBeltIsIgnoredByTheExpressPhaseAndMovesOneTile() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        List<Trace> t = run(createBoard(6, 3, createConveyor(1, 0, Direction.EAST)), programs(a));
        assertEquals(pos(1, 0), at(t, 1, ActivationStep.EXPRESS_BELT, "A"));
        assertEquals(pos(2, 0), at(t, 1, ActivationStep.BELT, "A"));
        assertEquals(pos(2, 0), a.getPosition());
    }

    @Test
    void verifyExpressBeltMovesTwoTilesInOneRegister() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        GameMap b = createBoard(7, 3, createExpressConveyor(1, 0, Direction.EAST), createExpressConveyor(2, 0, Direction.EAST), createExpressConveyor(3, 0, Direction.EAST));
        List<Trace> t = run(b, programs(a));
        assertEquals(pos(2, 0), at(t, 1, ActivationStep.EXPRESS_BELT, "A"));
        assertEquals(pos(3, 0), at(t, 1, ActivationStep.BELT, "A"));
    }

    @Test
    void verifyCardMovementIsFollowedByTheBeltInTheSameRegister() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(a, createProgram(CardType.MOVE_1));
        List<Trace> t = run(createBoard(6, 3, createConveyor(1, 0, Direction.EAST)), p);
        assertEquals(pos(1, 0), at(t, 1, ActivationStep.CARD, "A"));
        assertEquals(pos(2, 0), at(t, 1, ActivationStep.BELT, "A"));
    }

    @Test
    void verifyBeltBendingRightTurnsTheRobotRight() {
        Robot a = robot("A", 1, 0, Direction.EAST);
        run(createBoard(5, 4, createConveyor(1, 0, Direction.EAST), createConveyor(2, 0, Direction.SOUTH)), programs(a));
        assertEquals(Direction.SOUTH, a.getDirection());
        assertEquals(pos(2, 1), a.getPosition()); // carried on by the south belt next register
    }

    @Test
    void verifyBeltBendingLeftTurnsTheRobotLeft() {
        Robot a = robot("A", 1, 2, Direction.EAST);
        run(createBoard(5, 4, createConveyor(1, 2, Direction.EAST), createConveyor(2, 2, Direction.NORTH)), programs(a));
        assertEquals(Direction.NORTH, a.getDirection());
        assertEquals(pos(2, 1), a.getPosition());
    }

    @Test
    void verifyStraightBeltDoesNotTurnTheRobot() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        run(createBoard(6, 3, createConveyor(1, 0, Direction.EAST), createConveyor(2, 0, Direction.EAST)), programs(a));
        assertEquals(Direction.NORTH, a.getDirection());
    }

    @Test
    void verifyBeltAtTheBoardEdgeLeavesTheRobotInPlace() {
        Robot a = robot("A", 2, 0, Direction.EAST);
        run(createBoard(3, 3, createConveyor(2, 0, Direction.EAST)), programs(a));
        assertEquals(pos(2, 0), a.getPosition());
    }

    // ---- belt conflicts ----

    @Test
    void verifyRobotsCarriedOntoTheSameTileBothStay() {
        Robot a = robot("A", 1, 1, Direction.NORTH);
        Robot b = robot("B", 3, 1, Direction.NORTH);
        run(createBoard(5, 3, createConveyor(1, 1, Direction.EAST), createConveyor(3, 1, Direction.WEST)), programs(a, b));
        assertEquals(pos(1, 1), a.getPosition());
        assertEquals(pos(3, 1), b.getPosition());
    }

    @Test
    void verifyRobotIsBlockedByAStationaryRobotAhead() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        Robot b = robot("B", 2, 0, Direction.NORTH);
        run(createBoard(5, 3, createConveyor(1, 0, Direction.EAST)), programs(a, b));
        assertEquals(pos(1, 0), a.getPosition());
        assertEquals(pos(2, 0), b.getPosition());
    }

    @Test
    void verifyRobotsFollowingEachOtherAlongABeltMoveTogether() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        Robot b = robot("B", 2, 0, Direction.NORTH);
        List<Trace> t = run(createBoard(6, 3, createConveyor(1, 0, Direction.EAST), createConveyor(2, 0, Direction.EAST)), programs(a, b));
        assertEquals(pos(2, 0), at(t, 1, ActivationStep.BELT, "A"));
        assertEquals(pos(3, 0), at(t, 1, ActivationStep.BELT, "B"));
    }

    @Test
    void verifyRobotsThatWouldSwapPlacesStay() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        Robot b = robot("B", 2, 0, Direction.NORTH);
        run(createBoard(5, 3, createConveyor(1, 0, Direction.EAST), createConveyor(2, 0, Direction.WEST)), programs(a, b));
        assertEquals(pos(1, 0), a.getPosition());
        assertEquals(pos(2, 0), b.getPosition());
    }

    // ---- push panels ----

    @Test
    void pushPanelOnlyPushesInItsActiveRegisters() {
        Robot a = robot("A", 1, 1, Direction.NORTH);
        GameMap b = createBoard(5, 3, Tile.createPushPanelTile(1, 1, new PushPanel(Direction.EAST, List.of(2, 4))));
        List<Trace> t = run(b, programs(a));
        assertEquals(pos(1, 1), at(t, 1, ActivationStep.PUSH_PANEL, "A"));
        assertEquals(pos(2, 1), at(t, 2, ActivationStep.PUSH_PANEL, "A"));
        assertEquals(pos(2, 1), a.getPosition()); // no panel on the next tile
    }

    @Test
    void pushPanelAtTheBoardEdgeLeavesTheRobotInPlace() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        GameMap b = createBoard(3, 3, Tile.createPushPanelTile(0, 0, new PushPanel(Direction.NORTH, List.of(1, 2, 3, 4, 5))));
        run(b, programs(a));
        assertEquals(pos(0, 0), a.getPosition());
    }

    // ---- AGAIN ----

    @Test
    void verifyAgainRepeatsThePreviousRegister() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(a, createProgram(CardType.MOVE_1, CardType.AGAIN));
        run(createBoard(6, 1), p);
        assertEquals(pos(2, 0), a.getPosition());
    }

    @Test
    void verifyAgainInTheFirstRegisterDoesNothing() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(a, createProgram(CardType.AGAIN, CardType.MOVE_1));
        run(createBoard(6, 1), p);
        assertEquals(pos(1, 0), a.getPosition());
    }

    // ---- walls ----

    private static Tile createWall(int x, int y, boolean n, boolean e, boolean s, boolean w) {
        return Tile.createWithWalls(x, y, new Walls(n, e, s, w));
    }

    @Test
    void verifyWallOnTheNextTileBlocksABelt() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        run(createBoard(5, 3, createConveyor(1, 0, Direction.EAST), createWall(2, 0, false, false, false, true)), programs(a));
        assertEquals(pos(1, 0), a.getPosition());
    }

    @Test
    void verifyWallOnTheBeltTileBlocksIt() {
        Robot a = robot("A", 1, 0, Direction.NORTH);
        Tile beltWithWall = new Tile(1, 0, false, new Walls(false, true, false, false), false, false,
                null, new Conveyor(Direction.EAST), null, null, null);
        run(createBoard(5, 3, beltWithWall), programs(a));
        assertEquals(pos(1, 0), a.getPosition());
    }

    @Test
    void verifyWallBlocksPushPanel() {
        Robot a = robot("A", 1, 1, Direction.NORTH);
        Tile panelWithWall = new Tile(1, 1, false, new Walls(false, true, false, false), false, false,
                null, null, null, new PushPanel(Direction.EAST, List.of(1, 2, 3, 4, 5)), null);
        run(createBoard(5, 3, panelWithWall), programs(a));
        assertEquals(pos(1, 1), a.getPosition());
    }

    @Test
    void verifyWallStopsCardMovementAndLosesTheRemainingSpaces() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(a, createProgram(CardType.MOVE_3));
        run(createBoard(6, 1, createWall(2, 0, false, true, false, false)), p);
        assertEquals(pos(2, 0), a.getPosition());
    }

    // ---- robot pushing ----

    private Map<Robot, List<CardType>> moving(Robot mover, CardType card, Robot... others) {
        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(mover, createProgram(card));
        for (Robot o : others) p.put(o, createProgram());
        return p;
    }

    @Test
    void verifyMovingIntoARobotPushesIt() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Robot b = robot("B", 1, 0, Direction.NORTH);
        run(createBoard(5, 1), moving(a, CardType.MOVE_1, b));
        assertEquals(pos(1, 0), a.getPosition());
        assertEquals(pos(2, 0), b.getPosition());
        assertEquals(Direction.NORTH, b.getDirection());
    }

    @Test
    void pushingAChainMovesEveryRobotInIt() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Robot b = robot("B", 1, 0, Direction.EAST);
        Robot c = robot("C", 2, 0, Direction.EAST);
        run(createBoard(5, 1), moving(a, CardType.MOVE_1, b, c));
        assertEquals(pos(1, 0), a.getPosition());
        assertEquals(pos(2, 0), b.getPosition());
        assertEquals(pos(3, 0), c.getPosition());
    }

    @Test
    void moveTwoPushesTheRobotTwoTiles() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Robot b = robot("B", 1, 0, Direction.EAST);
        run(createBoard(5, 1), moving(a, CardType.MOVE_2, b));
        assertEquals(pos(2, 0), a.getPosition());
        assertEquals(pos(3, 0), b.getPosition());
    }

    @Test
    void pushingARobotIntoAWallMovesNobody() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Robot b = robot("B", 1, 0, Direction.EAST);
        run(createBoard(5, 1, createWall(1, 0, false, true, false, false)), moving(a, CardType.MOVE_1, b));
        assertEquals(pos(0, 0), a.getPosition());
        assertEquals(pos(1, 0), b.getPosition());
    }

    @Test
    void pushingAChainIntoTheBoardEdgeMovesNobody() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Robot b = robot("B", 1, 0, Direction.EAST);
        Robot c = robot("C", 2, 0, Direction.EAST);
        run(createBoard(3, 1), moving(a, CardType.MOVE_1, b, c));
        assertEquals(pos(0, 0), a.getPosition());
        assertEquals(pos(1, 0), b.getPosition());
        assertEquals(pos(2, 0), c.getPosition());
    }

    @Test
    void verifyBackingUpPushesARobotBehind() {
        Robot a = robot("A", 2, 0, Direction.EAST);
        Robot b = robot("B", 1, 0, Direction.EAST);
        run(createBoard(5, 1), moving(a, CardType.BACK_UP, b));
        assertEquals(pos(1, 0), a.getPosition());
        assertEquals(pos(0, 0), b.getPosition());
    }

    // ---- priority antenna ----

    /** The robots' ids in the order they played their cards, per register. */
    private Map<Integer, List<String>> turnOrder(GameMap b, Map<Robot, List<CardType>> programs) {
        Map<Integer, List<String>> order = new HashMap<>();
        resolver.resolveRound(b, programs, (register, phase, cards) -> {
            if (phase == ActivationStep.CARD) {
                order.put(register, cards.keySet().stream().map(Robot::getPlayerId).toList());
            }
        });
        return order;
    }

    @Test
    void turnOrderIsDecidedAgainAtTheStartOfEveryRegister() {
        // Antenna at (0, 2); hand-built boards face it east.
        GameMap b = createBoard(6, 6, Tile.createAntenna(0, 2));
        Robot near = robot("near", 1, 2, Direction.EAST);   // 1 space away
        Robot far = robot("far", 2, 5, Direction.NORTH);    // 2 + 3 = 5 spaces away

        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(far, createProgram(CardType.MOVE_2));   // listed first on purpose; ends on (2, 3), 3 spaces away
        p.put(near, createProgram(CardType.MOVE_3));  // ends on (4, 2), 4 spaces away

        Map<Integer, List<String>> order = turnOrder(b, p);

        assertEquals(List.of("near", "far"), order.get(1));
        assertEquals(List.of("far", "near"), order.get(2));
    }

    @Test
    void verifyWithoutAnAntennaRobotsKeepTheOrderTheyWereGivenIn() {
        Robot near = robot("near", 1, 2, Direction.EAST);
        Robot far = robot("far", 2, 5, Direction.NORTH);

        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(far, createProgram(CardType.MOVE_2));
        p.put(near, createProgram(CardType.MOVE_3));

        Map<Integer, List<String>> order = turnOrder(createBoard(6, 6), p);

        assertEquals(List.of("far", "near"), order.get(1));
        assertEquals(List.of("far", "near"), order.get(2));
    }

    @Test
    void verifyAMoveStopsInFrontOfTheAntenna() {
        Robot a = robot("A", 0, 0, Direction.EAST);
        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(a, createProgram(CardType.MOVE_3));

        run(createBoard(5, 1, Tile.createAntenna(3, 0)), p);

        assertEquals(pos(2, 0), a.getPosition());
    }

    @Test
    void verifyARobotCannotBePushedIntoTheAntenna() {
        Robot pusher = robot("pusher", 1, 0, Direction.EAST);
        Robot pushed = robot("pushed", 2, 0, Direction.EAST);
        Map<Robot, List<CardType>> p = new LinkedHashMap<>();
        p.put(pusher, createProgram(CardType.MOVE_1));
        p.put(pushed, createProgram());

        run(createBoard(5, 1, Tile.createAntenna(3, 0)), p);

        // Like pushing into a wall: neither robot moves.
        assertEquals(pos(1, 0), pusher.getPosition());
        assertEquals(pos(2, 0), pushed.getPosition());
    }

    @Test
    void verifyABeltCannotCarryARobotIntoTheAntenna() {
        Robot a = robot("A", 1, 0, Direction.NORTH);

        run(createBoard(4, 1, createConveyor(1, 0, Direction.EAST), Tile.createAntenna(2, 0)), programs(a));

        assertEquals(pos(1, 0), a.getPosition());
    }
}
