package com.example.demo.room.application;
import com.example.demo.room.domain.KickReason;
import com.example.demo.room.domain.ReservedRobotName;
import java.util.List;
import java.util.UUID;

public interface RoomEventPublisher {
    void playerKicked(UUID gameId, String playerId, KickReason reason);
    void robotNamesChanged(UUID gameId, List<ReservedRobotName> names);
}
