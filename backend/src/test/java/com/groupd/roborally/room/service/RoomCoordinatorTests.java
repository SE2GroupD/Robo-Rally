package com.groupd.roborally.room.service;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.*;

class RoomCoordinatorTests {
    private final RoomCoordinator coordinator = new RoomCoordinator();

    @Test
    void nestedNotificationsRunAfterTheWholeOperationAndOutsideTheLock() throws Exception {
        UUID gameId = UUID.randomUUID();
        List<String> steps = new ArrayList<>();
        try (var executor = Executors.newSingleThreadExecutor()) {
            coordinator.execute(gameId, () -> {
                coordinator.execute(gameId, () -> coordinator.publishAfterSuccess(() -> {
                    try {
                        assertEquals("available", executor.submit(() -> coordinator.execute(gameId, () -> "available"))
                                .get(5, TimeUnit.SECONDS));
                    } catch (Exception exception) {
                        fail(exception);
                    }
                    steps.add("published");
                }));
                assertTrue(steps.isEmpty());
                steps.add("updated");
            });
        }
        assertEquals(List.of("updated", "published"), steps);
    }

    @Test
    void failedOperationDiscardsNotificationsAndReleasesItsScope() {
        UUID gameId = UUID.randomUUID();
        List<String> notifications = new ArrayList<>();
        assertThrows(IllegalArgumentException.class, () -> coordinator.execute(gameId, () -> {
            coordinator.publishAfterSuccess(() -> notifications.add("rejected"));
            throw new IllegalArgumentException("rejected");
        }));
        coordinator.execute(gameId, () -> coordinator.publishAfterSuccess(() -> notifications.add("accepted")));
        assertEquals(List.of("accepted"), notifications);
    }

    @Test
    void failedPublisherDoesNotPreventOtherNotificationsOrFailAcceptedCommand() {
        List<String> notifications = new ArrayList<>();
        assertDoesNotThrow(() -> coordinator.execute(UUID.randomUUID(), () -> {
            coordinator.publishAfterSuccess(() -> { throw new IllegalStateException("transport unavailable"); });
            coordinator.publishAfterSuccess(() -> notifications.add("second"));
        }));
        assertEquals(List.of("second"), notifications);
    }

    @Test
    void sameRoomWaitsWhileIndependentRoomCanProceed() throws Exception {
        UUID gameId = UUID.randomUUID();
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch waiting = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(3)) {
            var first = executor.submit(() -> coordinator.execute(gameId, () -> {
                entered.countDown();
                await(release);
            }));
            try {
                await(entered);
                var second = executor.submit(() -> {
                    waiting.countDown();
                    return coordinator.execute(gameId, () -> "second");
                });
                await(waiting);
                assertThrows(TimeoutException.class, () -> second.get(100, TimeUnit.MILLISECONDS));
                assertEquals("other", executor.submit(() -> coordinator.execute(UUID.randomUUID(), () -> "other"))
                        .get(5, TimeUnit.SECONDS));
                release.countDown();
                first.get(5, TimeUnit.SECONDS);
                assertEquals("second", second.get(5, TimeUnit.SECONDS));
            } finally {
                release.countDown();
            }
        }
    }

    @Test
    void rejectsCrossRoomNestingInsteadOfRiskingLockOrderDeadlocks() {
        assertThrows(IllegalStateException.class, () -> coordinator.execute(UUID.randomUUID(), () ->
                coordinator.execute(UUID.randomUUID(), () -> {})));
    }

    static void await(CountDownLatch latch) {
        try {
            assertTrue(latch.await(5, TimeUnit.SECONDS), "Timed out waiting for concurrent operation");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new AssertionError(exception);
        }
    }
}
