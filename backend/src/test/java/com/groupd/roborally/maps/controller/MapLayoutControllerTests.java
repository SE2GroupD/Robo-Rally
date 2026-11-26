package com.groupd.roborally.maps.controller;

import com.groupd.roborally.config.BoardJsonConfig;

import com.groupd.roborally.security.SecurityConfig;
import com.groupd.roborally.maps.service.DefaultMapLayoutService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(MapLayoutController.class)
@Import({BoardJsonConfig.class, DefaultMapLayoutService.class, SecurityConfig.class})
@ActiveProfiles("test")
class MapLayoutControllerTests {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/maps"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsRepeatableFrontendCompatibleLayout() throws Exception {
        when(jwtDecoder.decode("preview-token")).thenReturn(Jwt.withTokenValue("preview-token")
                .header("alg", "test")
                .subject("preview-user")
                .build());

        mvc.perform(get("/api/maps").header("Authorization", "Bearer preview-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].mapId").value("extra-crispy"))
                .andExpect(jsonPath("$[0].boards.length()").value(2))
                .andExpect(jsonPath("$.length()").value(10))
                .andExpect(jsonPath("$[3].mapId").value("chop-shop-challenge"))
                .andExpect(jsonPath("$[3].boards.length()").value(3))
                .andExpect(jsonPath("$[2].mapId").value("burnout"))
                .andExpect(jsonPath("$[2].name").value("Burnout"))
                .andExpect(jsonPath("$[1].mapId").value("risky-crossing"))
                .andExpect(jsonPath("$[1].name").value("Risky Crossing"))
                .andExpect(jsonPath("$[1].boards[1].tiles[?(@.checkpointNumber == 1)].x").value(5))
                .andExpect(jsonPath("$[1].boards[1].tiles[?(@.checkpointNumber == 2)].y").value(0))
                .andExpect(jsonPath("$[4].mapId").value("dizzy-highway"))
                .andExpect(jsonPath("$[5].mapId").value("high-octane"))
                .andExpect(jsonPath("$[6].mapId").value("fractionation"))
                .andExpect(jsonPath("$[7].mapId").value("lost-bearings"))
                .andExpect(jsonPath("$[8].mapId").value("gear-stripper"))
                .andExpect(jsonPath("$[8].boards[2].rotation").value(270))
                .andExpect(jsonPath("$[9].mapId").value("heavy-merge-area"))
                .andExpect(jsonPath("$[9].name").value("Heavy Merge Area"))
                .andExpect(jsonPath("$[9].boards[0].kind").value("game"))
                .andExpect(jsonPath("$[9].boards[1].kind").value("start"))
                .andExpect(jsonPath("$[9].boards[1].x").value(10))
                .andExpect(jsonPath("$[9].boards[1].rotation").value(180));

        var first = mvc.perform(get("/api/maps").header("Authorization", "Bearer preview-token"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("application/json"))
                .andExpect(jsonPath("$[0].boards.length()").value(2))
                .andExpect(jsonPath("$[0].boards[0].boardId").value("start"))
                .andExpect(jsonPath("$[0].boards[0].kind").value("start"))
                .andExpect(jsonPath("$[0].boards[0].x").value(0))
                .andExpect(jsonPath("$[0].boards[0].y").value(0))
                .andExpect(jsonPath("$[0].boards[0].rotation").value(0))
                .andExpect(jsonPath("$[0].boards[0].tiles[0].isSpawnPoint").value(true))
                .andExpect(jsonPath("$[0].boards[0].tiles[0].conveyor").doesNotExist())
                .andExpect(jsonPath("$[0].boards[0].tiles[1].x").value(0))
                .andExpect(jsonPath("$[0].boards[0].tiles[1].y").value(3))
                .andExpect(jsonPath("$[0].boards[0].tiles[1].isSpawnPoint").value(true))
                .andExpect(jsonPath("$[0].boards[1].boardId").value("game-1"))
                .andExpect(jsonPath("$[0].boards[1].kind").value("game"))
                .andExpect(jsonPath("$[0].boards[1].x").value(3))
                .andExpect(jsonPath("$[0].boards[1].y").value(0))
                .andExpect(jsonPath("$[0].boards[1].rotation").value(0))
                .andExpect(jsonPath("$[0].mapId").value("extra-crispy"))
                .andExpect(jsonPath("$[0].name").value("Extra Crispy"))
                .andExpect(jsonPath("$[0].boards[1].tiles[?(@.checkpointNumber == 1)].x").value(7))
                .andReturn().getResponse().getContentAsString();

        var second = mvc.perform(get("/api/maps").header("Authorization", "Bearer preview-token"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertEquals(first, second);
    }
}
