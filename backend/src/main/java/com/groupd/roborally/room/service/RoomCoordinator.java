package com.groupd.roborally.room.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

/** Serializes a room's application operations, including its optional game session.
 * Nested operations join the same scope. This is coordination, not rollback support.
 */
@Component
public class RoomCoordinator {
    private static final Logger LOGGER = LoggerFactory.getLogger(RoomCoordinator.class);
    private final Map<UUID, RoomLock> locks = new HashMap<>();
    private final ThreadLocal<Operation> currentOperation = new ThreadLocal<>();

    public <T> T execute(UUID gameId, Supplier<T> action) {
        Operation current = currentOperation.get();
        if (current != null) {
            if (!current.gameId.equals(gameId)) {
                throw new IllegalStateException("Cannot nest operations for different rooms.");
            }
            return action.get();
        }

        RoomLock roomLock;
        synchronized (locks) {
            roomLock = locks.computeIfAbsent(gameId, ignored -> new RoomLock());
            roomLock.users++;
        }
        Operation operation = new Operation(gameId);
        T result;
        roomLock.lock.lock();
        try {
            currentOperation.set(operation);
            result = action.get();
        } finally {
            currentOperation.remove();
            roomLock.lock.unlock();
            synchronized (locks) {
                if (--roomLock.users == 0) {
                    locks.remove(gameId);
                }
            }
        }
        // Only successful outer operations publish, after releasing every state lock.
        // A transport failure must not turn an accepted command into an apparent rejection.
        for (Runnable notification : operation.notifications) {
            try {
                notification.run();
            } catch (RuntimeException exception) {
                LOGGER.warn("Failed to publish notification for room {}", gameId, exception);
            }
        }
        return result;
    }

    public void execute(UUID gameId, Runnable action) {
        execute(gameId, () -> {
            action.run();
            return null;
        });
    }

    public void publishAfterSuccess(Runnable notification) {
        Operation operation = currentOperation.get();
        if (operation == null) {
            throw new IllegalStateException("Notifications must be captured inside a room operation.");
        }
        operation.notifications.add(notification);
    }

    private static final class RoomLock {
        private final ReentrantLock lock = new ReentrantLock();
        // Includes both active and waiting callers, guarded by locks.
        private int users;
    }

    private static final class Operation {
        private final UUID gameId;
        private final List<Runnable> notifications = new ArrayList<>();

        private Operation(UUID gameId) {
            this.gameId = gameId;
        }
    }
}
