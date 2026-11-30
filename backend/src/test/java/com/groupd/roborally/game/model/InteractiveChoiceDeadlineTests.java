package com.groupd.roborally.game.model;

import org.junit.jupiter.api.Test;
import java.time.Instant;
import static org.junit.jupiter.api.Assertions.*;

class InteractiveChoiceDeadlineTests {
    @Test
    void expiresExactlyFifteenSecondsAfterTheChoiceStarts() {
        Instant start = Instant.parse("2026-11-26T12:00:00Z");
        var deadline = InteractiveChoiceDeadline.start("player", 2, start);
        assertEquals(start.plusSeconds(15), deadline.expiresAt());
        assertFalse(deadline.hasExpired(start.plusSeconds(14)));
        assertTrue(deadline.hasExpired(start.plusSeconds(15)));
    }
}
