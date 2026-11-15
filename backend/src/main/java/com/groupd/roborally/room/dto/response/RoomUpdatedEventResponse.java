package com.groupd.roborally.room.dto.response;

import java.util.UUID;

/** Says only that the room changed; each member then reads their own view with the normal room request. */
public record RoomUpdatedEventResponse(UUID gameId) { }
