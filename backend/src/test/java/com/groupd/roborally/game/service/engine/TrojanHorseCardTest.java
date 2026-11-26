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

class TrojanHorseCardTest {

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
        session.addPlayer("b", B_START, Direction.EAST, new PlayerMat(pile(hand())));
        return session;
    }

    private void program(GameSession session, String playerId, CardType... registers) {
        engine.dealHand(session, playerId);
        engine.submitRegisters(session, playerId, List.of(registers));
    }

    private void playRound(GameSession session, CardType... aRegisters) {
        program(session, "a", aRegisters);
        program(session, "b", CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);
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

    private static long count(PlayerMat mat, Card card) {
        List<Card> all = new ArrayList<>(mat.getDrawPile());
        all.addAll(mat.getDiscardPile());
        all.addAll(mat.getCurrentHand());
        return all.stream().filter(c -> c == card).count();
    }

    @Test
    void trojanHorseGivesTwoSpamIsRemovedAndTheTopCardIsPlayedInItsRegister() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.TROJAN_HORSE, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT), Card.MOVE_2));
        GameSession session = sessionWith(aMat);

        playRound(session, CardType.TROJAN_HORSE, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);

        RobotActionSnapshot played = stepOf(session, 1, ActivationStep.CARD, "a");
        assertEquals(CardType.TROJAN_HORSE, played.card());
        assertEquals(CardType.MOVE_2, played.replacement());
        assertEquals(2, played.damageTaken());
        assertFalse(played.rebooted());
        // The replacement acted in register 1: Move 2 from (1,1) facing east ends on (3,1).
        assertEquals(3, played.x());
        assertEquals(1, played.y());

        assertEquals(0, count(aMat, Card.TROJAN_HORSE));
        assertEquals(2, count(aMat, Card.SPAM));
        assertNull(session.getActiveRound()); // nothing paused the round: no reboot, no choice
    }

    @Test
    void trojanHorseReplacementThatIsDamageIsHandledTheSameWay() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.TROJAN_HORSE, Card.TURN_RIGHT, Card.TURN_RIGHT, Card.TURN_RIGHT, Card.TURN_RIGHT),
                Card.SPAM, Card.TROJAN_HORSE, Card.TURN_RIGHT));
        GameSession session = sessionWith(aMat);

        playRound(session, CardType.TROJAN_HORSE, CardType.TURN_RIGHT, CardType.TURN_RIGHT, CardType.TURN_RIGHT, CardType.TURN_RIGHT);

        RobotActionSnapshot played = stepOf(session, 1, ActivationStep.CARD, "a");
        assertEquals(CardType.TURN_RIGHT, played.replacement());
        assertEquals(4, played.damageTaken()); // 2 SPAM for each of the two Trojan Horses
        assertEquals(Direction.SOUTH, played.direction());
        assertEquals(0, count(aMat, Card.TROJAN_HORSE));
        assertEquals(4, count(aMat, Card.SPAM));
    }

    @Test
    void emptyDeckIsRebuiltFromTheDiscardPileIncludingTheNewSpam() {
        // Nine cards in the deck and nothing after them: all are dealt, so the deck is empty when the Trojan Horse activates.
        PlayerMat aMat = new PlayerMat(hand(Card.TROJAN_HORSE, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1));
        GameSession session = sessionWith(aMat);

        playRound(session, CardType.TROJAN_HORSE, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1);

        RobotActionSnapshot played = stepOf(session, 1, ActivationStep.CARD, "a");
        // The four unplayed Turn Left cards and the 2 new SPAM made the new deck: a SPAM on top is removed, so a Turn Left plays.
        assertEquals(CardType.TURN_LEFT, played.replacement());
        assertEquals(2, played.damageTaken());
    }

    @Test
    void againAfterATrojanHorsePlaysTheTopCardInsteadOfRepeating() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.TROJAN_HORSE, Card.AGAIN, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT),
                Card.TURN_RIGHT, Card.TURN_LEFT));
        GameSession session = sessionWith(aMat);
        Robot a = session.getRobots().get("a");

        playRound(session, CardType.TROJAN_HORSE, CardType.AGAIN, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);

        // Register 1: the Trojan Horse is replaced by Turn Right (facing south).
        RobotActionSnapshot first = stepOf(session, 1, ActivationStep.CARD, "a");
        assertEquals(CardType.TURN_RIGHT, first.replacement());
        assertEquals(Direction.SOUTH, first.direction());
        // Register 2: Again does not repeat Turn Right (that would face west); the top card, Turn Left, is played: east again.
        RobotActionSnapshot second = stepOf(session, 2, ActivationStep.CARD, "a");
        assertEquals(CardType.AGAIN, second.card());
        assertEquals(CardType.TURN_LEFT, second.replacement());
        assertEquals(Direction.EAST, second.direction());
        assertEquals(0, second.damageTaken());
    }

    @Test
    void anAgainTwoRegistersAfterATrojanHorseRepeatsAsUsual() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.TROJAN_HORSE, Card.AGAIN, Card.AGAIN, Card.TURN_LEFT, Card.TURN_LEFT),
                Card.TURN_RIGHT, Card.TURN_LEFT));
        GameSession session = sessionWith(aMat);

        playRound(session, CardType.TROJAN_HORSE, CardType.AGAIN, CardType.AGAIN, CardType.TURN_LEFT, CardType.TURN_LEFT);

        // Register 2 played Turn Left from the deck (east); register 3's Again repeats it (north), with no further draw.
        RobotActionSnapshot third = stepOf(session, 3, ActivationStep.CARD, "a");
        assertEquals(CardType.AGAIN, third.card());
        assertNull(third.replacement());
        assertEquals(Direction.NORTH, third.direction());
    }

    @Test
    void againAfterAnOrdinaryCardStillRepeatsIt() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.TURN_RIGHT, Card.AGAIN, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT), Card.MOVE_3));
        GameSession session = sessionWith(aMat);

        playRound(session, CardType.TURN_RIGHT, CardType.AGAIN, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);

        RobotActionSnapshot second = stepOf(session, 2, ActivationStep.CARD, "a");
        assertNull(second.replacement());
        assertEquals(Direction.WEST, second.direction()); // Turn Right twice
    }

    @Test
    void wormDrawnInPlaceOfATrojanHorseStillReboots() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.TROJAN_HORSE, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1), Card.WORM));
        GameSession session = sessionWith(aMat);
        Robot a = session.getRobots().get("a");

        playRound(session, CardType.TROJAN_HORSE, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1);

        RobotActionSnapshot played = stepOf(session, 1, ActivationStep.CARD, "a");
        assertEquals(CardType.TROJAN_HORSE, played.card());
        assertEquals(CardType.WORM, played.replacement());
        assertTrue(played.rebooted());
        assertEquals(4, played.damageTaken()); // 2 SPAM from the Trojan Horse, 2 from the reboot
        assertTrue(session.getActiveRound().isWaitingForRebootDirection(a));
    }

    @Test
    void spamStillIsReplacedWithoutDamage() {
        PlayerMat aMat = new PlayerMat(pile(hand(Card.SPAM, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT, Card.TURN_LEFT), Card.TURN_RIGHT));
        GameSession session = sessionWith(aMat);

        playRound(session, CardType.SPAM, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT, CardType.TURN_LEFT);

        RobotActionSnapshot played = stepOf(session, 1, ActivationStep.CARD, "a");
        assertEquals(CardType.TURN_RIGHT, played.replacement());
        assertEquals(0, played.damageTaken());
    }
}
