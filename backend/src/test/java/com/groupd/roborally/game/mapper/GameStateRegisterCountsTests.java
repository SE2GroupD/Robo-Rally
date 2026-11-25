package com.groupd.roborally.game.mapper;

import com.groupd.roborally.game.dto.response.GameStateResponse;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.service.GameSnapshotFactory;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

/** What every player's browser receives about how far the others are with programming. */
class GameStateRegisterCountsTests {

    private final UUID gameId = UUID.randomUUID();
    private final GameSession session = new GameSession(new GameMap(5, 5, List.of(), List.of()));

    private PlayerMat handOf(Card card) {
        PlayerMat mat = new PlayerMat(Collections.nCopies(9, card));
        mat.drawCards(9);
        return mat;
    }

    private GameStateResponse publicState() {
        return GameStateMapper.mapToGameStateResponse(GameSnapshotFactory.createGameStateResult(gameId, session));
    }

    @Test
    void theCountsReachTheClientsAndStartAtZero() {
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(1, 0), Direction.EAST);

        assertEquals(Map.of("a", 0, "b", 0), publicState().registerCounts());
    }

    @Test
    void theCountsFollowThePlayersAndAnUpdateIsASubmittedProgram() {
        PlayerMat submitter = handOf(Card.MOVE_1);
        session.addPlayer("a", new Position(0, 0), Direction.EAST);
        session.addPlayer("b", new Position(1, 0), Direction.EAST, submitter);
        session.setRegisterProgress("a", 3);

        submitter.discardRemainingHand(Collections.nCopies(5, Card.MOVE_1));

        GameStateResponse state = publicState();
        assertEquals(Map.of("a", 3, "b", 5), state.registerCounts());
        assertEquals(List.of("b"), state.lockedInPlayerIds());
    }

    @Test
    void noCardTypeOfAnyPlayerIsInTheStateWhileProgramming() {
        PlayerMat hidden = handOf(Card.U_TURN);
        session.addPlayer("a", new Position(0, 0), Direction.EAST, hidden);
        session.addPlayer("b", new Position(1, 0), Direction.EAST, handOf(Card.WEASEL_ROUTINE));
        session.setRegisterProgress("a", 4);
        session.setRegisterProgress("b", 5);

        String json = JsonMapper.builder().build().writeValueAsString(publicState());

        for (CardType type : CardType.values()) {
            assertFalse(json.contains(type.name()), "The state must not contain the card type " + type);
        }
        assertFalse(json.contains("lockedRegisters"));
    }

    @Test
    void aSubmittedProgramStaysHiddenToo() {
        PlayerMat submitter = handOf(Card.MOVE_3);
        session.addPlayer("a", new Position(0, 0), Direction.EAST, submitter);
        submitter.discardRemainingHand(Collections.nCopies(5, Card.MOVE_3));

        String json = JsonMapper.builder().build().writeValueAsString(publicState());

        assertFalse(json.contains(CardType.MOVE_3.name()));
        assertEquals(5, publicState().registerCounts().get("a"));
    }
}
