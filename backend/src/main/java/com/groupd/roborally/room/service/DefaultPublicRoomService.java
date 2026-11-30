package com.groupd.roborally.room.service;

import com.groupd.roborally.room.messaging.RoomEventPublisher;
import com.groupd.roborally.room.exception.PublicRoomStatusException;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.PublicRoom;
import com.groupd.roborally.room.model.PublicRoomStatus;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.repository.FinishedPublicRoomRepository;
import com.groupd.roborally.room.repository.FinishedPublicRoomRepository.Finish;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;

@Service
public class DefaultPublicRoomService implements PublicRoomService {
    private static final Logger LOGGER = LoggerFactory.getLogger(DefaultPublicRoomService.class);
    private static final int FINISHED_ROOM_LIMIT = 15;
    private static final Comparator<PublicRoom> ACTIVE_ROOM_ORDER = Comparator.comparing(PublicRoom::mine).reversed()
            .thenComparing(PublicRoom::status)
            .thenComparing(PublicRoom::roomName, String.CASE_INSENSITIVE_ORDER)
            .thenComparing(PublicRoom::gameId);

    private final RoomService roomService;
    private final RoomCoordinator coordinator;
    private final Map<UUID, String> roomNamesByGameId = new ConcurrentHashMap<>();
    private final FinishedPublicRoomRepository finishedRooms;
    private final Map<UUID, Finish> pendingFinishes = new ConcurrentHashMap<>();

    private final RoomEventPublisher roomEventPublisher;

    public DefaultPublicRoomService(RoomService roomService, RoomCoordinator coordinator,
                                    RoomEventPublisher roomEventPublisher, FinishedPublicRoomRepository finishedRooms) {
        this.roomService = roomService;
        this.coordinator = coordinator;
        this.roomEventPublisher = roomEventPublisher;
        this.finishedRooms = finishedRooms;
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
                roomNamesByGameId.putIfAbsent(gameId, hostName(room) + "'s battle room");
            } else {
                roomNamesByGameId.remove(gameId);
            }
            if (roomEventPublisher != null) coordinator.publishAfterSuccess(roomEventPublisher::publishPublicRoomsChanged);
            return room;
        });
    }

    @Override
    public boolean isPublic(UUID gameId) {
        return coordinator.execute(gameId, () -> roomNamesByGameId.containsKey(gameId));
    }

    @Override
    public List<PublicRoom> listPublicRooms(String playerId) {
        Map<UUID, PublicRoom> activeRooms = new HashMap<>();
        for (UUID gameId : roomNamesByGameId.keySet()) {
            coordinator.execute(gameId, () -> {
                GameRoom room = roomService.getRoomByGameId(gameId);
                String roomName = roomNamesByGameId.get(gameId);
                if (room != null && roomName != null) {
                    int capacity = roomService.getRoomCapacity(room);
                    boolean mine = room.players().stream().anyMatch(player -> player.playerId().equals(playerId));
                    activeRooms.put(gameId, summarize(room, roomName, capacity, activeStatus(room, capacity), mine));
                }
            });
        }
        pendingFinishes.values().forEach(this::persistFinish);
        List<PublicRoom> recentFinishes = finishedRooms.findRecent(FINISHED_ROOM_LIMIT);
        recentFinishes.forEach(entry -> activeRooms.remove(entry.gameId()));
        pendingFinishes.keySet().forEach(activeRooms::remove);
        return Stream.concat(activeRooms.values().stream().sorted(ACTIVE_ROOM_ORDER), recentFinishes.stream()).toList();
    }

    @Override
    public void finishRoom(GameRoom room) {
        UUID gameId = room.gameId();
        coordinator.execute(gameId, () -> {
            String roomName = roomNamesByGameId.get(gameId);
            if (roomName == null) return;

            int capacity = roomService.getRoomCapacity(room);
            Finish finish = new Finish(summarize(room, roomName, capacity, PublicRoomStatus.FINISHED, false), Instant.now());
            pendingFinishes.put(gameId, finish);
            roomNamesByGameId.remove(gameId);
            persistFinish(finish);
            if (roomEventPublisher != null) coordinator.publishAfterSuccess(roomEventPublisher::publishPublicRoomsChanged);
        });
    }

    @Override
    public GameRoom joinPublicRoom(UUID gameId, String playerName, String playerId) {
        return coordinator.execute(gameId, () -> {
            GameRoom room = requireActivePublicRoom(gameId);
            if (room.status() == RoomStatus.STARTED) {
                throw new PublicRoomStatusException(PublicRoomStatus.STARTED, "This room has already started.");
            }
            return roomService.joinRoom(room.roomCode(), playerName, playerId);
        });
    }

    @Override
    public GameRoom rejoinPublicRoom(UUID gameId, String playerId) {
        return coordinator.execute(gameId, () -> {
            requireActivePublicRoom(gameId);
            return roomService.getRoom(gameId, playerId);
        });
    }

    private GameRoom requireActivePublicRoom(UUID gameId) {
        if (!roomNamesByGameId.containsKey(gameId)) {
            if (pendingFinishes.containsKey(gameId) || finishedRooms.exists(gameId)) {
                throw new PublicRoomStatusException(PublicRoomStatus.FINISHED, "This game has already finished.");
            }
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Public room not found.");
        }
        GameRoom room = roomService.getRoomByGameId(gameId);
        if (room == null) {
            roomNamesByGameId.remove(gameId);
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Public room not found.");
        }
        return room;
    }

    private PublicRoomStatus activeStatus(GameRoom room, int capacity) {
        if (room.status() == RoomStatus.STARTED) return PublicRoomStatus.STARTED;
        return room.players().size() >= capacity ? PublicRoomStatus.FULL : PublicRoomStatus.OPEN;
    }

    private void persistFinish(Finish finish) {
        UUID gameId = finish.room().gameId();
        try {
            finishedRooms.save(finish);
            pendingFinishes.remove(gameId, finish);
        } catch (DataAccessException exception) {
            // The game can finish even if the database is temporarily unavailable. Retry on the next list request.
            LOGGER.warn("Could not save finished public room {}: {}", gameId, exception.getClass().getSimpleName());
        }
    }

    private PublicRoom summarize(GameRoom room, String roomName, int capacity, PublicRoomStatus status, boolean mine) {
        return new PublicRoom(room.gameId(), roomName, hostName(room), room.players().size(), capacity, status, mine);
    }

    private String hostName(GameRoom room) {
        return room.players().stream().filter(player -> player.playerId().equals(room.hostPlayerId()))
                .map(RoomPlayer::playerName).findFirst().orElse("Unknown host");
    }
}
