package com.example.demo.room.domain;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

class ExceptionTests {

    @Test
    void exceptionIsUncheckedAndKeepsItsMessage() {
        var notFound = new RoomNotFoundException("Room 42 not found");

        assertInstanceOf(RuntimeException.class, notFound);
        assertEquals("Room 42 not found", notFound.getMessage());
    }
}
