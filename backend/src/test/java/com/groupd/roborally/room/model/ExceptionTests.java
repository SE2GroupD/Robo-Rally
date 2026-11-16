package com.groupd.roborally.room.model;

import com.groupd.roborally.room.exception.RoomNotFoundException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

class ExceptionTests {

    @Test
    void verifyExceptionIsUncheckedAndKeepsItsMessage() {
        var notFound = new RoomNotFoundException("Room 42 not found");

        assertInstanceOf(RuntimeException.class, notFound);
        assertEquals("Room 42 not found", notFound.getMessage());
    }
}
