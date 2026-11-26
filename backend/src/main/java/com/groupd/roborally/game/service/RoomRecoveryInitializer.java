package com.groupd.roborally.game.service;

import tools.jackson.databind.ObjectMapper;
import com.groupd.roborally.game.dto.response.GameSnapshotResponse;
import com.groupd.roborally.game.entity.GameSnapshotEntity;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.repository.GameSnapshotRepository;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.repository.RoomRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
public class RoomRecoveryInitializer {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoomRecoveryInitializer.class);

    private final GameSnapshotRepository snapshotRepository;
    private final RoomRepository roomRepository;
    private final ObjectMapper objectMapper;

    public RoomRecoveryInitializer(
            GameSnapshotRepository snapshotRepository,
            RoomRepository roomRepository,
            ObjectMapper objectMapper) {
        this.snapshotRepository = snapshotRepository;
        this.roomRepository = roomRepository;
        this.objectMapper = objectMapper;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void restoreRoomsFromSnapshots() {
        List<GameSnapshotEntity> snapshots;
        try {
            snapshots = snapshotRepository.findAll();
        } catch (Exception e) {
            LOGGER.debug("Skipping snapshot room recovery (snapshot table unavailable): {}", e.getMessage());
            return;
        }
        for (GameSnapshotEntity entity : snapshots) {
            try {
                GameSnapshotResponse dto = objectMapper.readValue(
                        entity.getSnapshotJson(), GameSnapshotResponse.class);
                if (dto.version != GameSnapshotResponse.CURRENT_VERSION) {
                    LOGGER.error("Rejected snapshot for gameId={}: unsupported format version {}",
                            entity.getGameId(), dto.version);
                    continue;
                }
                UUID gameId = UUID.fromString(dto.gameId);
                if (roomRepository.findById(gameId) != null) {
                    continue;
                }
                List<RoomPlayer> players = dto.robots.stream()
                        .map(r -> new RoomPlayer(
                                r.playerId,
                                r.playerName != null ? r.playerName : r.playerId,
                                r.avatarId != null ? r.avatarId : 1,
                                new Position(r.startX, r.startY),
                                r.robotName != null ? r.robotName : "Robot"))
                        .toList();
                String hostId = dto.hostPlayerId != null
                        ? dto.hostPlayerId
                        : players.getFirst().playerId();
                String code = dto.roomCode != null
                        ? dto.roomCode
                        : gameId.toString().substring(0, 6).toUpperCase();
                int maxPlayers = dto.maxPlayers > 0 ? dto.maxPlayers : Math.max(players.size(), 2);

                GameRoom restoredRoom = new GameRoom(
                        gameId, code, hostId, players, RoomStatus.STARTED, dto.training, dto.mapId, maxPlayers,
                        dto.wormInStartingDecks, dto.trojanHorseInStartingDecks);
                roomRepository.save(restoredRoom);
                LOGGER.info("Restored started room from snapshot: gameId={}, round={}", gameId, dto.round);
            } catch (Exception e) {
                LOGGER.warn("Could not rehydrate room for snapshot gameId={}", entity.getGameId(), e);
            }
        }
    }
}