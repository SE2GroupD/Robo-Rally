package com.groupd.roborally.room.application;
import com.groupd.roborally.room.domain.KickReason;
import com.groupd.roborally.room.domain.ReservedRobotName;
import java.util.List;
import java.util.UUID;

public interface RoomEventPublisher {
    void publishPlayerKicked(UUID roomId, String playerId, KickReason reason);
    void publishRobotNamesChanged(UUID roomId, List<ReservedRobotName> names);
}
