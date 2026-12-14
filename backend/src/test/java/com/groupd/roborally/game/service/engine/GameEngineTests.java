package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

/** Exercises the domain model's programming -> activation transition without Spring or mocks. */
class GameEngineTests {
    private final GameEngine engine = new GameEngine();

    private GameSession session() {
        var session = new GameSession(new GameMap(100, 100, List.of(), List.of()));
        session.addPlayer("a", new Position(20, 20), Direction.EAST);
        session.addPlayer("b", new Position(70, 70), Direction.WEST);
        return session;
    }

    private List<CardType> createProgram(List<Card> hand) {
        return hand.stream().map(Card::type).filter(card -> card != CardType.WEASEL_ROUTINE
                && card != CardType.SANDBOX_ROUTINE && card != CardType.AGAIN).limit(5).toList();
    }

    @Test
    void verifyEachPlayerOwnsTheirHandAndFiveRegistersBeforeActivation() {
        var session = session();
        var a = engine.dealHand(session, "a");
        var b = engine.dealHand(session, "b");
        assertEquals(9, a.size());
        assertEquals(a, engine.dealHand(session, "a"));

        engine.submitRegisters(session, "a", createProgram(a));
        assertEquals(1, session.getRound());
        assertTrue(session.getPlayerMat("a").isLockedIn());
        assertEquals(5, session.getPlayerMat("a").getLockedRegisters().size());
        assertFalse(session.getPlayerMat("b").isLockedIn());
        assertEquals(b, engine.dealHand(session, "b"));

        engine.submitRegisters(session, "b", createProgram(b));
        assertEquals(2, session.getRound());
        assertNull(session.getActiveRound());
        assertEquals(5, session.getLastResolution().steps().size());
        assertEquals(2, session.getLastResolution().startingRobots().size());
        assertEquals(9, session.getPlayerMat("a").getDiscardPileSize());
        assertEquals(9, session.getPlayerMat("b").getDiscardPileSize());
        assertEquals(9, engine.dealHand(session, "a").size());
    }

    @Test
    void rejectedProgramDoesNotLockOrDiscardCards() {
        var session = session();
        var hand = engine.dealHand(session, "a");
        assertThrows(IllegalArgumentException.class,
                () -> engine.submitRegisters(session, "a", List.of(CardType.MOVE_1)));
        assertEquals(hand, engine.dealHand(session, "a"));
        assertFalse(session.getPlayerMat("a").isLockedIn());
        assertEquals(0, session.getPlayerMat("a").getDiscardPileSize());
    }

    @Test
    void rejectsAgainInTheFirstRegister() {
        var session = session();
        var hand = engine.dealHand(session, "a");
        assertThrows(IllegalArgumentException.class, () -> engine.submitRegisters(session, "a",
                List.of(CardType.AGAIN, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1)));
        assertEquals(hand, engine.dealHand(session, "a"));
        assertFalse(session.getPlayerMat("a").isLockedIn());
    }

    @Test
    void verifyLeavingStopsAnActiveBattleWhenOnlyOnePlayerRemains() {
        var session = session();
        engine.removePlayer(session, "b");
        assertTrue(session.isStopped());
        assertEquals(1, session.getRobots().size());
        assertThrows(IllegalStateException.class, () -> engine.dealHand(session, "a"));
    }
}
