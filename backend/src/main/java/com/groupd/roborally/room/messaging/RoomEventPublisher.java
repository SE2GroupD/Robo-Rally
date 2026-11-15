package com.groupd.roborally.room.messaging;
import com.groupd.roborally.room.model.KickReason;
import com.groupd.roborally.room.model.ReservedRobotName;
import java.util.List;
import java.util.UUID;

public interface RoomEventPublisher {
    void publishPlayerKicked(UUID roomId, String playerId, KickReason reason);
    void publishRobotNamesChanged(UUID roomId, List<ReservedRobotName> names);
    void publishRoomUpdated(UUID roomId);
    /** Tells everyone browsing public rooms to load the list again. */
    void publishPublicRoomsChanged();
}
