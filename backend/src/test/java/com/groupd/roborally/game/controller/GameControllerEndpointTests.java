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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
                                roomId, 12, 10, List.of(), List.of(), 3, List.of(), List.of(), List.of(), 2, null,
                                false, null, List.of(), List.of(), null,
                                new AntennaResultResponse(0, 4, Direction.EAST), 1L, java.util.Map.of(),
                                java.util.Map.of("player-1", 3), null, null, null, null));

                mvc.perform(get("/api/game/" + roomId + "/state"))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.width").value(12))
                                .andExpect(jsonPath("$.round").value(3))
                                .andExpect(jsonPath("$.antenna.x").value(0))
                                .andExpect(jsonPath("$.antenna.y").value(4))
                                .andExpect(jsonPath("$.antenna.facing").value("EAST"))
                                .andExpect(jsonPath("$.registerCounts['player-1']").value(3));
        }

        @Test
        void savesDraftOnlyForTheAuthenticatedPlayer() throws Exception {
                mvc.perform(put("/api/game/" + roomId + "/program-draft")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"registers\":[null,\"MOVE_1\",null,null,\"TURN_LEFT\"],\"expectedRound\":2}"))
                                .andExpect(status().isNoContent());
                verify(service).updateProgramDraft(roomId, "player-1",
                                java.util.Arrays.asList(null, CardType.MOVE_1, null, null, CardType.TURN_LEFT), 2);
        }

        @Test
        void verifyAFinishedActivationIsReportedForTheAuthenticatedPlayer() throws Exception {
                mvc.perform(post("/api/game/" + roomId + "/activation/2/finished"))
                                .andExpect(status().isNoContent());

                verify(service).finishActivation(roomId, "player-1", 2);
        }

        @Test
        void verifyFilledRegistersAreReportedForTheAuthenticatedPlayer() throws Exception {
                mvc.perform(put("/api/game/" + roomId + "/register-progress")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"filledRegisters\":3,\"expectedRound\":2}"))
                                .andExpect(status().isNoContent());

                verify(service).updateRegisterProgress(roomId, "player-1", 3, 2);
        }

        @Test
        void verifyTheRoundIsOptionalWhenReportingFilledRegisters() throws Exception {
                mvc.perform(put("/api/game/" + roomId + "/register-progress")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"filledRegisters\":0}"))
                                .andExpect(status().isNoContent());

                verify(service).updateRegisterProgress(roomId, "player-1", 0, null);
        }

        @Test
        void verifyReportingFilledRegistersWithoutANumberIsABadRequest() throws Exception {
                mvc.perform(put("/api/game/" + roomId + "/register-progress")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                                .andExpect(status().isBadRequest());
        }

        @Test
        void verifyAnInvalidCountBecomesBadRequestAndAStaleRoundAConflict() throws Exception {
                doThrow(new IllegalArgumentException("Filled registers must be between 0 and 5."))
                                .when(service).updateRegisterProgress(roomId, "player-1", 9, null);
                doThrow(new IllegalStateException("The round changed. Refresh the game snapshot before retrying."))
                                .when(service).updateRegisterProgress(roomId, "player-1", 2, 1);

                mvc.perform(put("/api/game/" + roomId + "/register-progress")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"filledRegisters\":9}"))
                                .andExpect(status().isBadRequest());
                mvc.perform(put("/api/game/" + roomId + "/register-progress")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"filledRegisters\":2,\"expectedRound\":1}"))
                                .andExpect(status().isConflict());
        }

        @Test
        void verifyAChoiceIsPassedOnForTheAuthenticatedPlayer() throws Exception {
                mvc.perform(post("/api/game/" + roomId + "/choice")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"choice\":\"U_TURN\",\"expectedDeadline\":\"2026-11-26T12:00:00Z\"}"))
                                .andExpect(status().isNoContent());

                verify(service).chooseAction(roomId, "player-1", CardType.U_TURN, null, java.time.Instant.parse("2026-11-26T12:00:00Z"));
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
                                .content("{\"choice\":\"U_TURN\",\"expectedRound\":4,\"expectedDeadline\":\"2026-11-26T12:00:00Z\"}"))
                                .andExpect(status().isNoContent());
                verify(service).chooseAction(roomId, "player-1", CardType.U_TURN, 4, java.time.Instant.parse("2026-11-26T12:00:00Z"));
        }

        @Test
        void pauseRequestVoteReadyProlongAndResumeEarlyEndpointsDelegateForAuthenticatedPlayer() throws Exception {
                mvc.perform(post("/api/game/" + roomId + "/pause/request"))
                                .andExpect(status().isNoContent());
                verify(service).requestPause(roomId, "player-1");

                mvc.perform(post("/api/game/" + roomId + "/pause/request")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"resumeAtEpochMs\":2000000000000}"))
                                .andExpect(status().isNoContent());
                verify(service).requestPause(roomId, "player-1", java.time.Instant.ofEpochMilli(2000000000000L));

                mvc.perform(post("/api/game/" + roomId + "/pause/vote")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"approve\":true}"))
                                .andExpect(status().isNoContent());
                verify(service).castPauseVote(roomId, "player-1", true);

                mvc.perform(post("/api/game/" + roomId + "/pause/ready")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"ready\":true}"))
                                .andExpect(status().isNoContent());
                verify(service).setResumeReady(roomId, "player-1", true);

                mvc.perform(post("/api/game/" + roomId + "/pause/prolong")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"resumeAtEpochMs\":2000000300000}"))
                                .andExpect(status().isNoContent());
                verify(service).prolongPause(roomId, "player-1", java.time.Instant.ofEpochMilli(2000000300000L));

                mvc.perform(post("/api/game/" + roomId + "/pause/resume-early"))
                                .andExpect(status().isNoContent());
                verify(service).resumePauseEarly(roomId, "player-1");
        }

        @Test
        void pauseEndpointsReturnBadRequestForMissingProlongTimeAndConflictOnIllegalState() throws Exception {
                mvc.perform(post("/api/game/" + roomId + "/pause/prolong")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                                .andExpect(status().isBadRequest())
                                .andExpect(content().string("A new resume time is required."));

                org.mockito.Mockito.doThrow(new IllegalStateException("Only the host can resume the game early."))
                                .when(service).resumePauseEarly(roomId, "player-1");
                mvc.perform(post("/api/game/" + roomId + "/pause/resume-early"))
                                .andExpect(status().isConflict())
                                .andExpect(content().string("Only the host can resume the game early."));
        }
}
