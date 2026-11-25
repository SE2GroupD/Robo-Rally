package com.groupd.roborally.room.repository;

import com.groupd.roborally.room.model.PublicRoom;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface FinishedPublicRoomRepository {
    record Finish(PublicRoom room, Instant finishedAt) { }

    void save(Finish finish);

    List<PublicRoom> findRecent(int limit);

    boolean exists(UUID gameId);
}
