package com.example.demo.service;

import com.example.demo.model.CardType;
import com.example.demo.model.Direction;
import com.example.demo.model.GameBoard;
import com.example.demo.model.Position;
import com.example.demo.model.Robot;
import com.example.demo.model.Tile;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ActiveGameTest {

    private static final List<CardType> PROGRAM = List.of(
            CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1);

    private static ActiveGame newGame() {
        return new ActiveGame(new GameBoard(5, 5, List.of(Tile.checkpoint(1, 1, 1)), List.of()));
    }

    @Test
    void robotAddedDirectlyStartsWithCheckpointProgress() {
        ActiveGame game = newGame();
        game.addRobot(new Robot("bot", new Position(1, 1), Direction.EAST));

        assertEquals(1, game.getNextCheckpointFor("bot"));
        assertEquals(List.of(), game.getCompletedCheckpointsFor("bot"));
    }

    @Test
    void leavingPlayerNoLongerBlocksTheRound() {
        ActiveGame game = newGame();
        game.addPlayer("a", new Position(0, 0), Direction.EAST);
        game.addPlayer("b", new Position(0, 1), Direction.EAST);
        game.submitRegisters("a", PROGRAM);
        assertFalse(game.allPlayersHaveSubmitted());

        game.removePlayer("b");

        assertTrue(game.allPlayersHaveSubmitted());
        assertEquals(1, game.buildResolutionInput().size());
    }

    @Test
    void finishingARoundClearsSubmissionsAndAdvancesTheRound() {
        ActiveGame game = newGame();
        game.addPlayer("a", new Position(0, 0), Direction.EAST);
        game.submitRegisters("a", PROGRAM);

        game.finishRound(null);

        assertEquals(2, game.getRound());
        assertFalse(game.allPlayersHaveSubmitted());
        assertTrue(game.buildResolutionInput().isEmpty());
    }

    @Test
    void unknownPlayersAreRejected() {
        ActiveGame game = newGame();

        assertThrows(IllegalStateException.class, () -> game.getDeck("ghost"));
        assertThrows(IllegalStateException.class, () -> game.submitRegisters("ghost", PROGRAM));
        assertThrows(IllegalStateException.class, () -> game.setPlayerReady("ghost", true));
        assertThrows(IllegalStateException.class, () -> game.getNextCheckpointFor("ghost"));
    }
}
