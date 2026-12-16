package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.request.ChooseActionRequest;
import com.groupd.roborally.game.model.CardType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ChooseActionRequestTests {
    @Test
    void choiceOnlyConstructorLeavesOptionalFieldsUnset() {
        var request = new ChooseActionRequest(CardType.TURN_LEFT);
        assertEquals(CardType.TURN_LEFT, request.choice());
        assertNull(request.expectedRound());
        assertNull(request.direction());
        assertNull(request.expectedDeadline());
    }

    @Test
    void choiceAndRoundConstructorLeavesOtherOptionalFieldsUnset() {
        var request = new ChooseActionRequest(CardType.MOVE_2, 3);
        assertEquals(CardType.MOVE_2, request.choice());
        assertEquals(3, request.expectedRound());
        assertNull(request.direction());
        assertNull(request.expectedDeadline());
    }
}
