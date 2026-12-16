package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.dto.response.GameStateResponse;
import com.groupd.roborally.game.dto.response.PendingChoiceResponse;
import com.groupd.roborally.game.dto.response.PendingChoiceResultResponse;
import com.groupd.roborally.game.dto.response.PlayerHandResponse;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.ChoiceKind;
import com.groupd.roborally.game.model.Direction;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class LegacyResponseDefaultsTests {
    @Test
    void olderChoiceResponsesDefaultToCardChoiceWithoutDeadline() {
        var response = new PendingChoiceResponse("player", 1, CardType.WEASEL_ROUTINE, List.of(CardType.TURN_LEFT));
        var result = new PendingChoiceResultResponse("player", 1, CardType.WEASEL_ROUTINE, List.of(CardType.TURN_LEFT));
        assertEquals(ChoiceKind.CARD, response.kind());
        assertEquals(List.of(), response.directions());
        assertNull(response.deadline());
        assertEquals(ChoiceKind.CARD, result.kind());
        assertEquals(List.of(), result.directions());
        assertNull(result.deadline());
    }

    @Test
    void rebootChoiceConstructorKeepsDirectionsWithoutADeadline() {
        var response = new PendingChoiceResponse("player", 2, null, List.of(), ChoiceKind.REBOOT_DIRECTION, List.of(Direction.NORTH));
        assertEquals(ChoiceKind.REBOOT_DIRECTION, response.kind());
        assertEquals(List.of(Direction.NORTH), response.directions());
        assertNull(response.deadline());
    }

    @Test
    void olderHandResponseHasNoAutomaticProgram() {
        var response = new PlayerHandResponse("player", List.of(CardType.MOVE_1), 2, 3, List.of(), false);
        assertEquals(List.of(), response.draftRegisters());
        assertEquals(List.of(), response.autoProgram());
        assertEquals(List.of(), response.autoRegisterIndexes());
        assertNull(response.autoProgramRound());
    }
    @Test
    void olderGameStateResponseHasNoRegisterCountsOrDeadlines() {
        var response = new GameStateResultResponse(UUID.randomUUID(), 1, 1, List.of(), List.of(), 1,
                List.of(), List.of(), List.of(), 0, null, false, null, List.of(), List.of(), null, null,
                1L, Map.of("player", true));
        assertEquals(Map.of("player", true), response.readyPlayers());
        assertEquals(Map.of(), response.registerCounts());
        assertNull(response.programmingDeadline());
        assertNull(response.timedOutChoicePlayerId());
    }
    @Test
    void olderPublicGameStateResponseHasNoRegisterCountsOrDeadlines() {
        var response = new GameStateResponse(UUID.randomUUID(), 1, 1, List.of(), List.of(), 1,
                List.of(), List.of(), List.of(), 0, null, false, null, List.of(), List.of(), null, null,
                1L, Map.of("player", true));
        assertEquals(Map.of("player", true), response.readyPlayers());
        assertEquals(Map.of(), response.registerCounts());
        assertNull(response.programmingDeadline());
    }
}
