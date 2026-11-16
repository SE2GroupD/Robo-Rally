package com.groupd.roborally.config;

import com.groupd.roborally.security.JwtMockFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class WebSocketConfigTests {

    private final JwtDecoder decoder = mock(JwtDecoder.class);
    private final MessageChannel channel = mock(MessageChannel.class);
    private ChannelInterceptor interceptor;

    @BeforeEach
    void captureInterceptor() {
        ChannelRegistration registration = mock(ChannelRegistration.class);
        new WebSocketConfig(decoder, new com.groupd.roborally.security.messaging.StompRoomAccessRegistry(
                new com.groupd.roborally.room.repository.InMemoryRoomRepository(),
                new com.groupd.roborally.room.service.RoomCoordinator()), mock(org.springframework.beans.factory.ObjectProvider.class)).configureClientInboundChannel(registration);

        ArgumentCaptor<ChannelInterceptor> captor = ArgumentCaptor.forClass(ChannelInterceptor.class);
        verify(registration).interceptors(captor.capture(), org.mockito.ArgumentMatchers.any(com.groupd.roborally.security.messaging.StompSubscriptionReceiptInterceptor.class));
        interceptor = captor.getValue();
    }

    private static Message<byte[]> stomp(StompCommand command, String authorization) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        if (authorization != null) {
            accessor.addNativeHeader("Authorization", authorization);
        }
        accessor.setSessionId("test-session");
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }

    private static StompHeaderAccessor accessorOf(Message<?> message) {
        return MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
    }

    @Test
    void connectWithValidBearerTokenAttachesTheAuthenticatedUser() {
        when(decoder.decode("good-token")).thenReturn(JwtMockFactory.createJwt("player-1"));
        Message<byte[]> message = stomp(StompCommand.CONNECT, "Bearer good-token");

        Message<?> result = interceptor.preSend(message, channel);

        assertSame(message, result);
        var user = assertInstanceOf(JwtAuthenticationToken.class, accessorOf(result).getUser());
        assertEquals("player-1", user.getName());
    }

    @Test
    void connectWithoutAuthorizationIsRejected() {
        var error = assertThrows(IllegalArgumentException.class,
                () -> interceptor.preSend(stomp(StompCommand.CONNECT, null), channel));

        assertEquals("Missing Authorization header in STOMP CONNECT", error.getMessage());
        verifyNoInteractions(decoder);
    }

    @Test
    void connectWithNonBearerAuthorizationIsRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> interceptor.preSend(stomp(StompCommand.CONNECT, "Basic abc"), channel));
        verifyNoInteractions(decoder);
    }

    @Test
    void connectWithATokenTheDecoderRejectsIsRejected() {
        when(decoder.decode("bad-token")).thenThrow(new BadJwtException("bad"));

        var error = assertThrows(IllegalArgumentException.class,
                () -> interceptor.preSend(stomp(StompCommand.CONNECT, "Bearer bad-token"), channel));

        assertEquals("Invalid JWT token over STOMP", error.getMessage());
    }

    @Test
    void rejectsCommandsWithoutAnAuthenticatedConnection() {
        Message<byte[]> message = stomp(StompCommand.SEND, null);

        assertThrows(org.springframework.security.access.AccessDeniedException.class, () -> interceptor.preSend(message, channel));
        verifyNoInteractions(decoder);
    }
}
