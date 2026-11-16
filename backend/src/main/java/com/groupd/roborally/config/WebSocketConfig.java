package com.groupd.roborally.config;

import com.groupd.roborally.security.messaging.StompInboundInterceptor;
import com.groupd.roborally.security.messaging.StompRoomAccessRegistry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.ObjectProvider;
import com.groupd.roborally.security.messaging.StompSubscriptionReceiptInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.broker.OrderedMessageChannelDecorator;
import org.springframework.messaging.support.ExecutorChannelInterceptor;
import org.springframework.messaging.MessageHandler;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
@Order(Ordered.HIGHEST_PRECEDENCE + 99)
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    private final JwtDecoder jwtDecoder;
    private final StompRoomAccessRegistry access;
    private final ObjectProvider<MessageChannel> outboundChannel;
    @Value("${app.cors.allowed-origins}")
    private String[] allowedOrigins;

    public WebSocketConfig(JwtDecoder jwtDecoder, StompRoomAccessRegistry access,
                           @Qualifier("clientOutboundChannel") ObjectProvider<MessageChannel> outboundChannel) {
        this.jwtDecoder = jwtDecoder;
        this.access = access;
        this.outboundChannel = outboundChannel;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic");
        config.setApplicationDestinationPrefixes("/app");
        config.setPreservePublishOrder(true);
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/api/ws-roborally").setAllowedOrigins(allowedOrigins).withSockJS();
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new StompInboundInterceptor(jwtDecoder, access),
                new StompSubscriptionReceiptInterceptor(outboundChannel::getObject));
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ExecutorChannelInterceptor() {
            @Override
            public Message<?> beforeHandle(Message<?> message, MessageChannel channel, MessageHandler handler) {
                Message<?> authorized = access.authorizeOutbound(message);
                if (authorized == null) {
                    // A rejected message never reaches the socket handler that normally advances
                    // the ordered queue. Release it so other authorized subscriptions can proceed.
                    Runnable next = OrderedMessageChannelDecorator.getNextMessageTask(message);
                    if (next != null) next.run();
                }
                return authorized;
            }
        });
    }
}
