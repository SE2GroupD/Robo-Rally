package com.groupd.roborally.profile.controller;

import com.groupd.roborally.profile.dto.request.UpdateProfileRequest;
import com.groupd.roborally.profile.dto.response.ProfileResponse;
import com.groupd.roborally.profile.exception.InvalidProfileException;
import com.groupd.roborally.profile.service.ProfileService;
import com.groupd.roborally.security.JwtMockFactory;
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

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProfileControllerTests {

    private MockMvc mvc;
    private ProfileService profileService;
    private final String authenticatedUser = "pilot-42";

    @BeforeEach
    void setUp() {
        profileService = mock(ProfileService.class);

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

        mvc = MockMvcBuilders.standaloneSetup(new ProfileController(profileService))
                .setCustomArgumentResolvers(principalResolver)
                .build();
    }

    @Test
    void getMyProfileReturnsTheSignedInPlayersProfile() throws Exception {
        when(profileService.getProfile(authenticatedUser)).thenReturn(new ProfileResponse(2, 4, "Hi"));

        mvc.perform(get("/api/profile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favouriteRobot").value(2))
                .andExpect(jsonPath("$.avatarId").value(4))
                .andExpect(jsonPath("$.bio").value("Hi"));
    }

    @Test
    void anEmptyProfileHasNoValues() throws Exception {
        when(profileService.getProfile(authenticatedUser)).thenReturn(new ProfileResponse(null, null, null));

        mvc.perform(get("/api/profile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favouriteRobot").doesNotExist())
                .andExpect(jsonPath("$.bio").doesNotExist());
    }

    @Test
    void getPlayerProfileReturnsAnotherPlayersProfile() throws Exception {
        when(profileService.getProfile("someone-else")).thenReturn(new ProfileResponse(1, null, "Other"));

        mvc.perform(get("/api/profile/someone-else"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favouriteRobot").value(1))
                .andExpect(jsonPath("$.bio").value("Other"));
    }

    @Test
    void updateSavesTheProfileOfTheSignedInPlayerOnly() throws Exception {
        when(profileService.updateProfile(any(), any())).thenReturn(new ProfileResponse(3, 5, "New bio"));

        mvc.perform(put("/api/profile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"favouriteRobot\":3,\"avatarId\":5,\"bio\":\"New bio\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bio").value("New bio"));

        verify(profileService).updateProfile(authenticatedUser, new UpdateProfileRequest(3, 5, "New bio"));
    }

    @Test
    void anInvalidProfileIsRejectedWithTheReason() throws Exception {
        when(profileService.updateProfile(any(), any()))
                .thenThrow(new InvalidProfileException("The bio can have at most 200 characters. Yours has 201."));

        mvc.perform(put("/api/profile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bio\":\"too long\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_PROFILE"))
                .andExpect(jsonPath("$.message").value("The bio can have at most 200 characters. Yours has 201."));
    }
}
