package com.groupd.roborally.game.controller;

import com.groupd.roborally.game.dto.response.MatchHistoryResponse;
import com.groupd.roborally.game.dto.response.MatchPlayerResponse;
import com.groupd.roborally.game.service.MatchHistoryService;
import com.groupd.roborally.security.JwtMockFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MatchHistoryControllerTests {

    private MockMvc mvc;
    private MatchHistoryService historyService;
    private final String authenticatedUser = "pilot-42";

    @BeforeEach
    void setUp() {
        historyService = mock(MatchHistoryService.class);

        HandlerMethodArgumentResolver principalResolver = new HandlerMethodArgumentResolver() {
            @Override
            public boolean supportsParameter(MethodParameter parameter) {
                return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
            }

            @Override
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                          NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                return JwtMockFactory.createJwt(authenticatedUser);
            }
        };

        mvc = MockMvcBuilders.standaloneSetup(new MatchHistoryController(historyService))
                .setCustomArgumentResolvers(principalResolver)
                .build();
    }

    @Test
    void getMyMatchHistoryReturnsListOfMatches() throws Exception {
        UUID matchId = UUID.randomUUID();
        MatchPlayerResponse myResult = new MatchPlayerResponse(authenticatedUser, "Pilot 42", 1, "Twonky", 1, 3, true);
        MatchHistoryResponse item = new MatchHistoryResponse(
                matchId, "ROOM12", "risky-crossing", "Risky Crossing",
                false, Instant.now(), 6, 3, "COMPLETED",
                authenticatedUser, "Pilot 42", myResult, List.of(myResult)
        );

        when(historyService.getPlayerMatchHistory(authenticatedUser)).thenReturn(List.of(item));

        mvc.perform(get("/api/history"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].matchId").value(matchId.toString()))
                .andExpect(jsonPath("$[0].mapName").value("Risky Crossing"))
                .andExpect(jsonPath("$[0].rounds").value(6))
                .andExpect(jsonPath("$[0].myResult.won").value(true))
                .andExpect(jsonPath("$[0].myResult.rank").value(1));
    }
}
