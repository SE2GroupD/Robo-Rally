package com.groupd.roborally.room.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public class IncompleteSelectionsException extends ResponseStatusException {
    public IncompleteSelectionsException() {
        super(HttpStatus.CONFLICT, "All players must select a robot and a start position before starting.");
    }
}
