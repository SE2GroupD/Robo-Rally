package com.groupd.roborally.room.model;

import java.util.UUID;

public record PublicRoom(UUID gameId, String roomName, String hostPlayerName,
                         int playerCount, int capacity, PublicRoomStatus status, boolean mine) { }
