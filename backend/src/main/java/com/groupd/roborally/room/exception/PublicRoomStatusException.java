package com.groupd.roborally.room.exception;

import com.groupd.roborally.room.model.PublicRoomStatus;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public class PublicRoomStatusException extends ResponseStatusException {
    private final PublicRoomStatus roomStatus;

    public PublicRoomStatusException(PublicRoomStatus roomStatus, String message) {
        super(HttpStatus.CONFLICT, message);
        this.roomStatus = roomStatus;
    }

    public PublicRoomStatus getRoomStatus() {
        return roomStatus;
    }
}
