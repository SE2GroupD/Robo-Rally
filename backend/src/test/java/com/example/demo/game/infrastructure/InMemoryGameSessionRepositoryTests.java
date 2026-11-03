package com.example.demo.game.infrastructure;

import com.example.demo.game.domain.GameBoard;
import com.example.demo.game.domain.GameSession;
import org.junit.jupiter.api.Test;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;

class InMemoryGameSessionRepositoryTests {
    @Test
    void concurrentFirstRequestsShareOneSessionAndRemovalAllowsANewGame() throws Exception {
        var repository = new InMemoryGameSessionRepository();
        var id = UUID.randomUUID();
        var created = new AtomicInteger();
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(8)) {
            var futures = new ArrayList<Future<GameSession>>();
            for (int i = 0; i < 8; i++) {
                futures.add(executor.submit(() -> {
                    start.await();
                    return repository.getOrCreate(id, () -> {
                        created.incrementAndGet();
                        return new GameSession(new GameBoard(5, 5, List.of(), List.of()));
                    });
                }));
            }
            start.countDown();
            var session = futures.getFirst().get(5, TimeUnit.SECONDS);
            for (var future : futures) assertSame(session, future.get(5, TimeUnit.SECONDS));
            assertEquals(1, created.get());
            assertSame(session, repository.find(id));
            repository.remove(id);
            assertNull(repository.find(id));
            assertNull(repository.find(UUID.randomUUID()));
            assertNotSame(session, repository.getOrCreate(id,
                    () -> new GameSession(new GameBoard(5, 5, List.of(), List.of()))));
        }
    }
}
