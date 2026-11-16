package com.groupd.roborally.room.service;

import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.concurrent.ConcurrentHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class DefaultPublicRoomService implements PublicRoomService {
    private final RoomService roomService;
    private final RoomCoordinator coordinator;
    private final Map<UUID, String> roomNamesByGameId = new ConcurrentHashMap<>();

    private final RoomEventPublisher roomEventPublisher;

    public DefaultPublicRoomService(RoomService roomService, RoomCoordinator coordinator) {
        this(roomService, coordinator, null);
    }

    @Autowired
    public DefaultPublicRoomService(RoomService roomService, RoomCoordinator coordinator, RoomEventPublisher roomEventPublisher) {
        this.roomService = roomService;
        this.coordinator = coordinator;
        this.roomEventPublisher = roomEventPublisher;
    }

    @Override
    public GameRoom setVisibility(UUID gameId, String playerId, boolean publicRoom) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = roomService.getRoom(gameId, playerId);
            if (!room.hostPlayerId().equals(playerId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host can change room visibility.");
            }
            if (room.status() != RoomStatus.WAITING || room.training()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Only waiting battle rooms can change visibility.");
            }
            if (publicRoom) {
                String hostName = room.players().stream()
                        .filter(player -> player.playerId().equals(playerId))
                        .findFirst().orElseThrow().playerName();
                roomNamesByGameId.putIfAbsent(gameId, hostName + "'s battle room");
            } else {
                roomNamesByGameId.remove(gameId);
            }
            if (roomEventPublisher != null) coordinator.publishAfterSuccess(roomEventPublisher::publishPublicRoomsChanged);
            return room;
        });
    }

    @Override
    public boolean isPublic(UUID gameId) {
        return coordinator.execute(gameId, () -> {
            return roomNamesByGameId.containsKey(gameId);
        });
    }

    @Override
    public List<PublicRoom> listPublicRooms() {
        List<PublicRoom> publicRooms = new ArrayList<>();
        for (Map.Entry<UUID, String> entry : roomNamesByGameId.entrySet()) {
            coordinator.execute(entry.getKey(), () -> {
                GameRoom room = roomService.getRoomByGameId(entry.getKey());
                String roomName = roomNamesByGameId.get(entry.getKey());
                if (room != null && roomName != null && room.status() == RoomStatus.WAITING) {
                    publicRooms.add(new PublicRoom(room, roomName));
                }
            });
        }
        publicRooms.sort(Comparator.comparing(PublicRoom::roomName, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(publicRoom -> publicRoom.room().roomCode()));
        return List.copyOf(publicRooms);
    }

    @Override
    public void removeRoom(UUID gameId) {
        coordinator.execute(gameId, () -> { roomNamesByGameId.remove(gameId); });
    }

    @Override
    public GameRoom joinPublicRoom(UUID gameId, String playerName, String playerId) {
        return coordinator.execute(gameId, () -> {
            if (!roomNamesByGameId.containsKey(gameId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Public room not found.");
            }
            GameRoom room = roomService.getRoomByGameId(gameId);
            if (room == null) {
                roomNamesByGameId.remove(gameId);
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Public room not found.");
            }
            return roomService.joinRoom(room.roomCode(), playerName, playerId);
        });
    }
}
