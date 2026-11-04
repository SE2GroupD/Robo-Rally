package com.groupd.roborally.security.messaging;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.simp.broker.SimpleBrokerMessageHandler;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ExecutorChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.support.MessageHeaderAccessor;

import java.util.function.Supplier;

/** Confirms broker registration before a reconnecting client fetches its REST snapshot.
 * The simple broker does not provide subscription receipts itself.
 */
public class StompSubscriptionReceiptInterceptor implements ExecutorChannelInterceptor {
    private final Supplier<MessageChannel> outboundChannel;

    public StompSubscriptionReceiptInterceptor(Supplier<MessageChannel> outboundChannel) {
        this.outboundChannel = outboundChannel;
    }

    @Override
    public void afterMessageHandled(Message<?> message, MessageChannel channel, MessageHandler handler, Exception exception) {
        if (exception != null || !(handler instanceof SimpleBrokerMessageHandler)) return;
        var request = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (request == null || request.getCommand() != StompCommand.SUBSCRIBE || request.getReceipt() == null) return;
        var receipt = StompHeaderAccessor.create(StompCommand.RECEIPT);
        receipt.setSessionId(request.getSessionId());
        receipt.setReceiptId(request.getReceipt());
        outboundChannel.get().send(MessageBuilder.createMessage(new byte[0], receipt.getMessageHeaders()));
    }
}
