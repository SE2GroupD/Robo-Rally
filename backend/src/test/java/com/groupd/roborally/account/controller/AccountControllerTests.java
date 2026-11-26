package com.groupd.roborally.account.controller;

import com.groupd.roborally.account.service.AccountService;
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

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AccountControllerTests {

    private MockMvc mvc;
    private AccountService accountService;
    private final String authenticatedUser = "pilot-42";

    @BeforeEach
    void setUp() {
        accountService = mock(AccountService.class);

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

        mvc = MockMvcBuilders.standaloneSetup(new AccountController(accountService))
                .setCustomArgumentResolvers(principalResolver)
                .build();
    }

    @Test
    void deletesTheSignedInPlayersAccountAndAnswersNoContent() throws Exception {
        mvc.perform(delete("/api/account"))
                .andExpect(status().isNoContent());

        verify(accountService).deleteAccountData(authenticatedUser);
    }

    @Test
    void thereIsNoWayToDeleteSomeoneElsesAccount() throws Exception {
        mvc.perform(delete("/api/account/someone-else"))
                .andExpect(status().isNotFound());

        verifyNoInteractions(accountService);
    }
}