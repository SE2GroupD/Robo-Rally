package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.response.AntennaResultResponse;
import com.groupd.roborally.game.service.ProgramSubmission;
import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.security.JwtMockFactory;

import com.groupd.roborally.controller.HealthController;

import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.service.GameService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GameControllerEndpointTests {

        private final GameService service = mock(GameService.class);
        private final UUID roomId = UUID.randomUUID();
        private final List<CardType> program = List.of(
                        CardType.MOVE_1, CardType.MOVE_2, CardType.TURN_LEFT, CardType.MOVE_3, CardType.U_TURN);
        private MockMvc mvc;

        @BeforeEach
        void setUp() {
                HandlerMethodArgumentResolver principalResolver = new HandlerMethodArgumentResolver() {
                        @Override
                        public boolean supportsParameter(MethodParameter parameter) {
                                return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                        }

                        @Override
                        public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                        NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                                return JwtMockFactory.createJwt("player-1");
                        }
                };
                mvc = MockMvcBuilders.standaloneSetup(new GameController(service), new HealthController())
                                .setCustomArgumentResolvers(principalResolver)
                                .build();
        }

        @Test
        void verifyHandIsReturnedForTheAuthenticatedPlayer() throws Exception {
                when(service.getPlayerHand(roomId, "player-1"))
                                .thenReturn(new PlayerHandResultResponse("player-1", program, 11, 0,
                                                Collections.emptyList(), false));

                mvc.perform(get("/api/game/" + roomId + "/hand"))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.playerId").value("player-1"))
                                .andExpect(jsonPath("$.cards.length()").value(5))
                                .andExpect(jsonPath("$.drawPileCount").value(11));
        }

        @Test
        void verifyFiveCardsAreLockedInForTheAuthenticatedPlayer() throws Exception {
                mvc.perform(post("/api/game/" + roomId + "/registers")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"registers\":[\"MOVE_1\",\"MOVE_2\",\"TURN_LEFT\",\"MOVE_3\",\"U_TURN\"]}"))
                                .andExpect(status().isOk())
                                .andExpect(content().string("Registers locked in successfully."));

                verify(service).submitPlayerRegisters(roomId, "player-1", new ProgramSubmission(program));
        }

        @Test
        void verifyBoardStateIsReturnedForTheAuthenticatedPlayer() throws Exception {
                when(service.getGameState(roomId, "player-1")).thenReturn(new GameStateResultResponse(
                                roomId, // 1. gameId
                                12, // 2. width
                                10, // 3. height
                                Collections.emptyList(), // 4. robots
                                Collections.emptyList(), // 5. tiles
                                3, // 6. round
                                Collections.emptyList(), // 7. lockedInPlayerIds
                                Collections.emptyList(), // 8. disconnectedPlayerIds
                                Collections.emptyList(), // 9. checkpointProgress (THIS WAS MISSING)
                                2, // 10. totalCheckpoints
                                null, // 11. winner
                                false, // 12. stopped
                                null, // 13. lastResolution
                                Collections.emptyList(), // 14. pendingChoices
                                null, // 15. layout
                                new AntennaResultResponse(0, 4, Direction.EAST), // 16. antenna
                                1L, // 17. revision (Use 1L for long)
                                Collections.emptyMap() // 18. readyPlayers
                ));

                mvc.perform(get("/api/game/" + roomId + "/state"))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.width").value(12))
                                .andExpect(jsonPath("$.round").value(3))
                                .andExpect(jsonPath("$.antenna.x").value(0))
                                .andExpect(jsonPath("$.antenna.y").value(4))
                                .andExpect(jsonPath("$.antenna.facing").value("EAST"));
        }

        @Test
        void verifyAChoiceIsPassedOnForTheAuthenticatedPlayer() throws Exception {
                mvc.perform(post("/api/game/" + roomId + "/choice")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"choice\":\"U_TURN\"}"))
                                .andExpect(status().isNoContent());

                verify(service).chooseAction(roomId, "player-1", CardType.U_TURN);
        }

        @Test
        void verifyInvalidSubmissionsBecomeBadRequest() throws Exception {
                doThrow(new IllegalArgumentException("Card MOVE_3 is not in the hand"))
                                .when(service).submitPlayerRegisters(eq(roomId), eq("player-1"), any());

                mvc.perform(post("/api/game/" + roomId + "/registers")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"registers\":[\"MOVE_1\",\"MOVE_2\",\"TURN_LEFT\",\"MOVE_3\",\"U_TURN\"]}"))
                                .andExpect(status().isBadRequest())
                                .andExpect(content().string("Card MOVE_3 is not in the hand"));
        }

        @Test
        void verifyStateConflictsBecomeConflict() throws Exception {
                when(service.getPlayerHand(roomId, "player-1"))
                                .thenThrow(new IllegalStateException("The game has not started yet."));

                mvc.perform(get("/api/game/" + roomId + "/hand"))
                                .andExpect(status().isConflict())
                                .andExpect(content().string("The game has not started yet."));
        }

        @Test
        void verifyHealthCheckReportsTheBackendIsRunning() throws Exception {
                mvc.perform(get("/api"))
                                .andExpect(status().isOk())
                                .andExpect(content().string(containsString("Robo Rally Backend is up and running!")));
        }

        @Test
        void passesExpectedRoundForRegisterAndChoiceCommands() throws Exception {
                mvc.perform(post("/api/game/" + roomId + "/registers").contentType(MediaType.APPLICATION_JSON)
                                .content("{\"registers\":[\"MOVE_1\",\"MOVE_2\",\"TURN_LEFT\",\"MOVE_3\",\"U_TURN\"],\"expectedRound\":4}"))
                                .andExpect(status().isOk());
                verify(service).submitPlayerRegisters(roomId, "player-1", new ProgramSubmission(program, 4));
                mvc.perform(post("/api/game/" + roomId + "/choice").contentType(MediaType.APPLICATION_JSON)
                                .content("{\"choice\":\"U_TURN\",\"expectedRound\":4}"))
                                .andExpect(status().isNoContent());
                verify(service).chooseAction(roomId, "player-1", CardType.U_TURN, 4);
        }
}