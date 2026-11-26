package com.groupd.roborally.game.service.engine;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.RegisterReplay;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.RobotActionSnapshot;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;

class WormCardTest {

    private static final Position A_START = new Position(1, 1);
    private static final Position B_START = new Position(4, 4);

    private final GameEngine engine = new GameEngine();

    /** A hand of nine cards first, then whatever should be on top of the deck after it. */
    private static List<Card> pile(List<Card> hand, Card... after) {
        List<Card> pile = new ArrayList<>(hand);
        Collections.addAll(pile, after);
        for (int i = 0; i < 6; i++) pile.add(Card.TURN_LEFT);
        return pile;
    }

    private static List<Card> hand(Card... first) {
        List<Card> hand = new ArrayList<>(List.of(first));
        while (hand.size() < 9) hand.add(Card.TURN_LEFT);
        return hand;
    }

    private GameSession sessionWith(PlayerMat aMat) {
        GameSession session = new GameSession(new GameMap(6, 6, List.of(), List.of(A_START, B_START)));
        session.addPlayer("a", A_START, Direction.EAST, aMat);
        session.addPlayer("b", B_START, Direction.EAST, new PlayerMat(pile(hand(Card.MOVE_1))));
        return session;
    }

    private void program(GameSession session, String playerId, CardType... registers) {
        engine.dealHand(session, playerId);
        engine.submitRegisters(session, playerId, List.of(registers));
    }

    private RobotActionSnapshot stepOf(GameSession session, int register, ActivationStep phase, String playerId) {
        return session.getLastResolution().steps().stream()
                .filter(step -> step.registerNumber() == register)
                .map(RegisterReplay::phases).flatMap(List::stream)
                .filter(p -> p.phase() == phase)
                .flatMap(p -> p.robots().stream())
                .filter(robot -> robot.playerId().equals(playerId))
                .findFirst().orElseThrow();
    }

    private static long wormsIn(PlayerMat mat) {
        List<Card> all = new ArrayList<>(mat.getDrawPile());
        all.addAll(mat.getDiscardPile());
        all.addAll(mat.getCurrentHand());
        return all.stream().filter(card -> card == Card.WORM).count();
    }

    @Test
    void wormRebootsTheRobotImmediatelyAndNothingIsPlayedInItsPlace() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.MOVE_1, Card.WORM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1), Card.MOVE_3));
        GameSession session = sessionWith(aMat);
        Robot a = session.getRobots().get("a");

        program(session, "a", CardType.MOVE_1, CardType.WORM, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1);
        program(session, "b", CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);

        // Register 1 moved the robot; the Worm in register 2 put it back on its start space and the round waits for its facing.
        assertEquals(A_START, a.getPosition());
        assertTrue(session.getActiveRound().isWaitingForRebootDirection(a));
        assertEquals(2, session.getActiveRound().getNextRegister());

        RobotActionSnapshot played = stepOf(session, 2, ActivationStep.CARD, "a");
        assertEquals(CardType.WORM, played.card());
        assertNull(played.replacement());
        assertTrue(played.rebooted());
        assertNull(played.fellX());
        assertNull(played.fellY());
        assertEquals(2, played.damageTaken());
        assertFalse(stepOf(session, 2, ActivationStep.CARD, "b").rebooted());

        engine.chooseRebootDirection(session, "a", Direction.NORTH);

        // The rest of a's program is cancelled: registers 3 to 5 play no card for it and it stays on its start space.
        assertNull(session.getActiveRound());
        assertNull(stepOf(session, 3, ActivationStep.CARD, "a").card());
        assertNull(stepOf(session, 5, ActivationStep.CARD, "a").card());
        assertEquals(A_START, a.getPosition());
        assertEquals(Direction.NORTH, a.getDirection());
    }

    @Test
    void wormLeavesTheDeckAndTheCancelledRegistersAreDiscarded() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.MOVE_1, Card.WORM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1), Card.MOVE_3));
        GameSession session = sessionWith(aMat);
        int cardsBefore = aMat.getDrawPileSize();

        program(session, "a", CardType.MOVE_1, CardType.WORM, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1);
        program(session, "b", CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        engine.chooseRebootDirection(session, "a", Direction.EAST);

        assertEquals(0, wormsIn(aMat));
        int total = aMat.getDrawPileSize() + aMat.getDiscardPileSize() + aMat.getCurrentHand().size();
        assertEquals(cardsBefore - 1 + 2, total); // the Worm is gone, the reboot added two SPAM
        assertEquals(cardsBefore - 9, aMat.getDrawPileSize()); // only the hand was drawn: nothing replaced the Worm
        assertEquals(2, aMat.getDiscardPile().stream().filter(card -> card == Card.SPAM).count());
    }

    @Test
    void wormDrawnInPlaceOfSpamAlsoReboots() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.SPAM, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1), Card.WORM));
        GameSession session = sessionWith(aMat);
        Robot a = session.getRobots().get("a");

        program(session, "a", CardType.SPAM, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1);
        program(session, "b", CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);

        assertTrue(session.getActiveRound().isWaitingForRebootDirection(a));
        RobotActionSnapshot played = stepOf(session, 1, ActivationStep.CARD, "a");
        assertEquals(CardType.SPAM, played.card());
        assertEquals(CardType.WORM, played.replacement());
        assertTrue(played.rebooted());
        assertEquals(A_START, a.getPosition()); // the Move 1 cards after it never ran

        engine.chooseRebootDirection(session, "a", Direction.EAST);
        assertEquals(0, wormsIn(aMat));
    }

    @Test
    void spamStillIsReplacedByTheTopCardWithoutRebooting() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.SPAM, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT), Card.MOVE_1));
        GameSession session = sessionWith(aMat);
        Robot a = session.getRobots().get("a");

        program(session, "a", CardType.SPAM, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        program(session, "b", CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);

        assertNull(session.getActiveRound());
        RobotActionSnapshot played = stepOf(session, 1, ActivationStep.CARD, "a");
        assertEquals(CardType.SPAM, played.card());
        assertEquals(CardType.MOVE_1, played.replacement());
        assertFalse(played.rebooted());
        assertEquals(new Position(2, 1), a.getPosition());
    }

    @Test
    void wormRebootsOnlyItsOwnRobot() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.WORM, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT)));
        GameSession session = sessionWith(aMat);

        program(session, "a", CardType.WORM, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        program(session, "b", CardType.MOVE_1, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
        engine.chooseRebootDirection(session, "a", Direction.SOUTH);

        // b is not rebooted: it moved one space in register 1 and kept playing cards in the later registers.
        assertFalse(stepOf(session, 1, ActivationStep.CARD, "b").rebooted());
        assertEquals(CardType.TURN_LEFT, stepOf(session, 5, ActivationStep.CARD, "b").card());
        assertEquals(new Position(5, 4), session.getRobots().get("b").getPosition());
    }
}
