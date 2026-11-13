package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.RobotActionSnapshot;
import com.groupd.roborally.game.model.Tile;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** SPAM activation and reboots through the whole programming -> activation flow of the engine. */
class DamageCardEngineTests {

    private final GameEngine engine = new GameEngine();

    /** Player a's mat: the first nine cards are the hand, then comes the rest of the deck, top first. */
    private static PlayerMat mat(List<Card> hand, Card... deckAfterHand) {
        List<Card> pile = new ArrayList<>(hand);
        pile.addAll(List.of(deckAfterHand));
        return new PlayerMat(pile);
    }

    private static List<Card> hand(Card... first) {
        List<Card> hand = new ArrayList<>(List.of(first));
        while (hand.size() < 9) hand.add(Card.POWER_UP);
        return hand;
    }

    private static List<CardType> program(CardType... cards) {
        List<CardType> list = new ArrayList<>(List.of(cards));
        while (list.size() < 5) list.add(CardType.POWER_UP);
        return list;
    }

    private GameSession session(GameMap map, PlayerMat aMat) {
        var session = new GameSession(map);
        session.addPlayer("a", new Position(2, 2), Direction.EAST, aMat);
        session.addPlayer("b", new Position(0, 8), Direction.EAST, new PlayerMat(hand()));
        return session;
    }

    private void submitBoth(GameSession session, List<CardType> aProgram) {
        engine.dealHand(session, "a");
        engine.dealHand(session, "b");
        engine.submitRegisters(session, "a", aProgram);
        engine.submitRegisters(session, "b", program());
    }

    private static long spamIn(List<Card> cards) {
        return cards.stream().filter(Card::isDamage).count();
    }

    private static RobotActionSnapshot step(GameSession session, int register, int phaseIndex, String playerId) {
        return session.getLastResolution().steps().get(register - 1).phases().get(phaseIndex).robots().stream()
                .filter(robot -> robot.playerId().equals(playerId)).findFirst().orElseThrow();
    }

    private static GameMap openBoard() {
        return new GameMap(10, 10, List.of(), List.of());
    }

    // ---- SPAM in a register ----

    @Test
    void aSpamInARegisterPlaysTheTopCardOfTheDeckInstead() {
        var session = session(openBoard(), mat(hand(Card.SPAM), Card.MOVE_2, Card.POWER_UP, Card.POWER_UP));

        submitBoth(session, program(CardType.SPAM));

        assertEquals(new Position(4, 2), session.getRobots().get("a").getPosition());
        var played = step(session, 1, 0, "a");
        assertEquals(CardType.SPAM, played.card());
        assertEquals(CardType.MOVE_2, played.replacement()); // every player sees what was played instead
    }

    @Test
    void thePlayedSpamIsRemovedFromTheDeckAndTheReplacementIsDiscardedLikeAPlayedCard() {
        var session = session(openBoard(), mat(hand(Card.SPAM), Card.MOVE_2, Card.POWER_UP, Card.POWER_UP));

        submitBoth(session, program(CardType.SPAM));

        PlayerMat mat = session.getPlayerMat("a");
        assertEquals(0, spamIn(mat.getDiscardPile()) + spamIn(mat.getDrawPile()));
        // 4 unplayed hand cards + 4 played cards + the replacement (the spam is gone)
        assertEquals(9, mat.getDiscardPileSize());
        assertTrue(mat.getDiscardPile().contains(Card.MOVE_2));
    }

    @Test
    void aReplacementThatIsSpamToo_isHandledTheSameWayUntilANonDamageCardIsPlayed() {
        var session = session(openBoard(), mat(hand(Card.SPAM), Card.SPAM, Card.SPAM, Card.MOVE_3, Card.POWER_UP));

        submitBoth(session, program(CardType.SPAM));

        assertEquals(new Position(5, 2), session.getRobots().get("a").getPosition());
        assertEquals(CardType.MOVE_3, step(session, 1, 0, "a").replacement());
        PlayerMat mat = session.getPlayerMat("a");
        assertEquals(0, spamIn(mat.getDiscardPile()) + spamIn(mat.getDrawPile()));
    }

    @Test
    void againRepeatsWhatReplacedTheSpam() {
        var session = session(openBoard(), mat(hand(Card.SPAM, Card.AGAIN), Card.MOVE_1, Card.POWER_UP));

        submitBoth(session, program(CardType.SPAM, CardType.AGAIN));

        assertEquals(new Position(4, 2), session.getRobots().get("a").getPosition());
    }

    @Test
    void aReplacementThatNeedsAChoiceWaitsForIt() {
        var session = session(openBoard(), mat(hand(Card.SPAM), Card.WEASEL_ROUTINE, Card.POWER_UP));

        submitBoth(session, program(CardType.SPAM));

        assertNotNull(session.getActiveRound());
        assertEquals(List.of(session.getRobots().get("a")), session.getActiveRound().getPlayersAwaitingChoice());
        assertEquals(Card.WEASEL_ROUTINE, session.getActiveRound().getCardAwaitingChoice(session.getRobots().get("a")));

        engine.chooseAction(session, "a", CardType.TURN_LEFT);

        assertNull(session.getActiveRound());
        assertEquals(Direction.NORTH, session.getRobots().get("a").getDirection());
    }

    @Test
    void withNoCardLeftToPlayASpamDoesNothing() {
        // a holds only five cards: nothing is left in the deck or the discard pile once they are programmed
        var session = session(openBoard(), new PlayerMat(List.of(Card.SPAM, Card.POWER_UP, Card.POWER_UP, Card.POWER_UP, Card.POWER_UP)));

        submitBoth(session, program(CardType.SPAM));

        assertEquals(new Position(2, 2), session.getRobots().get("a").getPosition());
        assertNull(step(session, 1, 0, "a").replacement());
    }

    // ---- reboot ----

    private GameSession pitSession() {
        // a starts at (2,2) facing east with a pit two spaces ahead at (4,2)
        var map = new GameMap(10, 10, List.of(Tile.createPit(4, 2)), List.of());
        return session(map, mat(hand(Card.MOVE_3, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1), Card.POWER_UP));
    }

    @Test
    void aRobotThatFallsGetsTwoSpamCardsInTheDiscardPileAndLosesItsRemainingRegisters() {
        var session = pitSession();
        PlayerMat mat = session.getPlayerMat("a");

        submitBoth(session, program(CardType.MOVE_3, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));

        assertEquals(2, spamIn(mat.getDiscardPile()));
        // 4 unplayed hand cards + the 4 discarded registers, now; the played register follows at the end of the round
        assertEquals(2 + 4 + 4, mat.getDiscardPileSize());
        assertNotNull(session.getActiveRound()); // waiting for the facing
        assertEquals(1, session.getRound());
        assertTrue(step(session, 1, 0, "a").rebooted() || session.getActiveRound() != null);
    }

    @Test
    void theRebootedRobotStartsOverOnItsStartSpaceAndItsPlayerChoosesTheFacing() {
        var session = pitSession();

        submitBoth(session, program(CardType.MOVE_3, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));
        assertEquals(new Position(2, 2), session.getRobots().get("a").getPosition()); // its start: no reboot token here
        assertEquals(List.of(session.getRobots().get("a")), session.getActiveRound().getPlayersAwaitingChoice());

        engine.chooseRebootDirection(session, "a", Direction.SOUTH);

        assertNull(session.getActiveRound());
        assertEquals(2, session.getRound());
        assertEquals(Direction.SOUTH, session.getRobots().get("a").getDirection());
        assertEquals(new Position(2, 2), session.getRobots().get("a").getPosition()); // no further moves this round
        PlayerMat mat = session.getPlayerMat("a");
        assertEquals(2, spamIn(mat.getDiscardPile()));
        assertEquals(2 + 4 + 5, mat.getDiscardPileSize()); // every programmed card is in the discard pile now
    }

    @Test
    void theReplayShowsTheFallAndTheDamage() {
        var session = pitSession();
        submitBoth(session, program(CardType.MOVE_3, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));
        engine.chooseRebootDirection(session, "a", Direction.NORTH);

        RobotActionSnapshot fall = step(session, 1, 0, "a");
        assertTrue(fall.rebooted());
        assertEquals(2, fall.damageTaken());
        assertEquals(2, fall.x());
        assertFalse(step(session, 1, 0, "b").rebooted());
    }

    @Test
    void theFacingCanOnlyBeChosenByTheRebootedPlayer() {
        var session = pitSession();
        submitBoth(session, program(CardType.MOVE_3, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));

        assertThrows(IllegalStateException.class, () -> engine.chooseRebootDirection(session, "b", Direction.NORTH));
        assertNotNull(session.getActiveRound());
    }

    @Test
    void aRobotThatFallsOffTheMapReboots() {
        var map = new GameMap(10, 10, List.of(), List.of());
        var session = new GameSession(map);
        session.addPlayer("a", new Position(5, 5), Direction.WEST, mat(hand(Card.MOVE_3, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1, Card.MOVE_1)));
        session.addPlayer("b", new Position(0, 9), Direction.EAST, new PlayerMat(hand()));
        session.getRobots().get("a").moveTo(new Position(1, 5));

        submitBoth(session, program(CardType.MOVE_3, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));

        assertEquals(new Position(5, 5), session.getRobots().get("a").getPosition());
        assertEquals(2, spamIn(session.getPlayerMat("a").getDiscardPile()));
        assertNotNull(session.getActiveRound());
    }
}
