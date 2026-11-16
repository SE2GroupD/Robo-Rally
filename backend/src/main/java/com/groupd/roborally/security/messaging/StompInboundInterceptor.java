package com.groupd.roborally.security.messaging;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

public class StompInboundInterceptor implements ChannelInterceptor {
    private final JwtDecoder decoder;
    private final StompRoomAccessRegistry access;

    public StompInboundInterceptor(JwtDecoder decoder, StompRoomAccessRegistry access) {
        this.decoder = decoder;
        this.access = access;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor headers = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (headers == null) throw new AccessDeniedException("STOMP headers required");
        StompCommand command = headers.getCommand();
        if (command == StompCommand.CONNECT || command == StompCommand.STOMP) {
            String authorization = headers.getFirstNativeHeader("Authorization");
            if (authorization == null || !authorization.startsWith("Bearer ")) {
                throw new IllegalArgumentException("Missing Authorization header in STOMP CONNECT");
            }
            try {
                var jwt = decoder.decode(authorization.substring(7));
                access.connect(headers.getSessionId(), jwt);
                headers.setUser(new JwtAuthenticationToken(jwt, java.util.List.of()));
            } catch (RuntimeException exception) {
                throw new IllegalArgumentException("Invalid JWT token over STOMP", exception);
            }
        } else if (command == StompCommand.DISCONNECT) {
            access.disconnect(headers.getSessionId());
        } else {
            var jwt = access.requireIdentity(headers.getSessionId());
            // Identity always comes from the authenticated connection, not native message headers.
            headers.setUser(new JwtAuthenticationToken(jwt, java.util.List.of()));
            if (command == StompCommand.SEND) {
                access.authorizeSend(headers.getSessionId(), headers.getDestination());
            } else if (command == StompCommand.SUBSCRIBE) {
                access.subscribe(headers.getSessionId(), headers.getSubscriptionId(), headers.getDestination());
            } else if (command == StompCommand.UNSUBSCRIBE) {
                access.unsubscribe(headers.getSessionId(), headers.getSubscriptionId());
            } else if (headers.getMessageType() != SimpMessageType.HEARTBEAT) {
                throw new AccessDeniedException("Unsupported STOMP command");
            }
        }
        return message;
    }
}
