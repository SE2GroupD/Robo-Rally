package com.groupd.roborally.room.messaging;

import java.util.UUID;

/** Revokes live room access without performing network I/O. Called under room coordination. */
public interface RoomAccessRevoker {
    void revokePlayer(UUID roomId, String playerId, boolean allowKickNotification);
    void revokeRoom(UUID roomId);
}
