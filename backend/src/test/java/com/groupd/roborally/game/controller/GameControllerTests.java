package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.request.SubmitProgramRequest;
import com.groupd.roborally.security.JwtMockFactory;

import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.service.GameService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;

class GameControllerTests {
    private final GameService service = mock(GameService.class);
    private final GameController controller = new GameController(service);
    private final UUID roomId = UUID.randomUUID();

    private final Jwt jwtMock = JwtMockFactory.createJwt("user-123");

    @ParameterizedTest
    @ValueSource(ints = { 1, 2, 3, 4 })
    void rejectsFewerThanFiveCards(int count) {
        var cards = List.of(
                CardType.MOVE_1,
                CardType.TURN_LEFT,
                CardType.MOVE_2,
                CardType.TURN_RIGHT,
                CardType.MOVE_3
        ).subList(0, count);
        var request = new SubmitProgramRequest(cards);

        assertEquals(400, controller.submitRegisters(roomId, request, jwtMock).getStatusCode().value());
        verifyNoInteractions(service);
    }

    static Stream<List<CardType>> invalidPrograms() {
        return Stream.of(null, List.<CardType>of(), Collections.nCopies(6, CardType.MOVE_1));
    }

    @ParameterizedTest
    @MethodSource("invalidPrograms")
    void rejectsInvalidPrograms(List<CardType> cards) {
        var response = controller.submitRegisters(roomId, new SubmitProgramRequest(cards), jwtMock);

        assertEquals(400, response.getStatusCode().value());
        assertEquals("Must submit exactly 5 cards.", response.getBody());
        verifyNoInteractions(service);
    }
    @Test
    void choicePresentationStartsTheTimerForTheAuthenticatedPlayer() {
        var presentationId = UUID.randomUUID();
        var response = controller.choiceReady(roomId, presentationId, jwtMock);
        assertEquals(204, response.getStatusCode().value());
        verify(service).startChoiceTimer(roomId, "user-123", presentationId);
    }

    @Test
    void interactiveChoiceWithoutDeadlineIsRejectedBeforeCallingTheService() {
        var request = new com.groupd.roborally.game.dto.request.ChooseActionRequest(CardType.TURN_LEFT, 1);
        assertThrows(IllegalArgumentException.class, () -> controller.choose(roomId, request, jwtMock));
        verifyNoInteractions(service);
    }
}