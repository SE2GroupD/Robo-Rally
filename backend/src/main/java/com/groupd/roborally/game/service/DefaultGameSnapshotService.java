package com.groupd.roborally.game.service;

import tools.jackson.databind.ObjectMapper;
import com.groupd.roborally.game.dto.response.GameSnapshotResponse;
import com.groupd.roborally.game.entity.GameSnapshotEntity;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.repository.GameSnapshotRepository;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.Position;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class DefaultGameSnapshotService implements GameSnapshotService {

    private static final Logger LOGGER = LoggerFactory.getLogger(DefaultGameSnapshotService.class);

    private final GameSnapshotRepository snapshotRepository;
    private final ObjectMapper objectMapper;

    public DefaultGameSnapshotService(GameSnapshotRepository snapshotRepository, ObjectMapper objectMapper) {
        this.snapshotRepository = snapshotRepository;
        this.objectMapper = objectMapper;
    }

    /**
     * Builds a DTO from the current session state, serializes it to JSON, and
     * upserts it in the DB.
     */
    public void saveSnapshot(GameRoom room, GameSession session) {
        UUID gameId = room.gameId();
        try {
            GameSnapshotResponse dto = new GameSnapshotResponse();
            dto.version = GameSnapshotResponse.CURRENT_VERSION;
            dto.gameId = gameId.toString();
            dto.mapId = room.mapId();
            dto.round = session.getRound();
            dto.roomCode = room.roomCode();
            dto.hostPlayerId = room.hostPlayerId();
            dto.training = room.training();
            dto.maxPlayers = room.maxPlayers();
            dto.wormInStartingDecks = room.wormInStartingDecks();
            dto.trojanHorseInStartingDecks = room.trojanHorseInStartingDecks();

            Map<String, RoomPlayer> roomPlayersById = new HashMap<>();
            for (RoomPlayer rp : room.players()) {
                roomPlayersById.put(rp.playerId(), rp);
            }

            List<GameSnapshotResponse.RobotDto> robotDtos = new ArrayList<>();
            for (Robot robot : session.getRobots().values()) {
                GameSnapshotResponse.RobotDto rDto = new GameSnapshotResponse.RobotDto();
                rDto.playerId = robot.getPlayerId();
                RoomPlayer rp = roomPlayersById.get(robot.getPlayerId());
                if (rp != null) {
                    rDto.playerName = rp.playerName();
                    rDto.avatarId = rp.avatarId();
                    rDto.robotName = rp.robotName();
                }
                rDto.x = robot.getPosition().x();
                rDto.y = robot.getPosition().y();
                rDto.direction = robot.getDirection().name();
                rDto.startX = robot.getStartPosition().x();
                rDto.startY = robot.getStartPosition().y();
                robotDtos.add(rDto);
            }
            dto.robots = robotDtos;

            Map<String, Integer> checkpoints = new HashMap<>();
            for (Robot robot : session.getRobots().values()) {
                String pid = robot.getPlayerId();
                checkpoints.put(pid, session.getNextCheckpointFor(pid));
            }
            dto.checkpoints = checkpoints;

            Map<String, GameSnapshotResponse.PlayerMatDto> previousRoundMats = loadExistingSameRoundMats(
                    gameId, session.getRound());

            Map<String, GameSnapshotResponse.PlayerMatDto> matDtos = new HashMap<>();
            for (Map.Entry<String, PlayerMat> entry : session.getPlayerMats().entrySet()) {
                String pid = entry.getKey();
                PlayerMat mat = entry.getValue();
                if (mat.isLockedIn() && previousRoundMats.containsKey(pid)) {
                    matDtos.put(pid, previousRoundMats.get(pid));
                    continue;
                }
                GameSnapshotResponse.PlayerMatDto mDto = new GameSnapshotResponse.PlayerMatDto();
                mDto.drawPile = Card.typesOf(mat.getDrawPile()).stream().map(Enum::name).toList();
                mDto.discardPile = Card.typesOf(mat.getDiscardPile()).stream().map(Enum::name).toList();
                mDto.hand = Card.typesOf(mat.getCurrentHand()).stream().map(Enum::name).toList();
                mDto.lockedRegisters = List.of();
                mDto.lockedIn = false;
                matDtos.put(pid, mDto);
            }
            dto.playerMats = matDtos;

            String json = objectMapper.writeValueAsString(dto);

            GameSnapshotEntity entity = new GameSnapshotEntity();
            entity.setGameId(gameId);
            entity.setVersion(GameSnapshotResponse.CURRENT_VERSION);
            entity.setSnapshotJson(json);
            entity.setSavedAt(Instant.now());
            snapshotRepository.save(entity);

            LOGGER.info("Snapshot saved: gameId={}, round={}", gameId, session.getRound());
        } catch (Exception e) {
            LOGGER.error("Failed to save snapshot for gameId={}", gameId, e);
        }
    }

    @Override
    public Optional<GameSnapshotResponse> loadSnapshot(UUID gameId) {
        Optional<GameSnapshotEntity> entityOpt;
        try {
            entityOpt = snapshotRepository.findByGameId(gameId);
        } catch (Exception e) {
            LOGGER.debug("Snapshot lookup unavailable for gameId={}: {}", gameId, e.getMessage());
            return Optional.empty();
        }
        return entityOpt.flatMap(entity -> {
            try {
                GameSnapshotResponse dto = objectMapper.readValue(entity.getSnapshotJson(), GameSnapshotResponse.class);
                if (dto.version != GameSnapshotResponse.CURRENT_VERSION) {
                    throw new IllegalStateException(
                            "Unsupported snapshot version " + dto.version + " for game " + gameId);
                }
                return Optional.of(dto);
            } catch (IllegalStateException e) {
                throw e;
            } catch (Exception e) {
                LOGGER.error("Failed to deserialize snapshot for gameId={}", gameId, e);
                return Optional.empty();
            }
        });
    }

    /**
     * Deletes the snapshot when the game ends.
     */
    public void deleteSnapshot(UUID gameId) {
        try {
            snapshotRepository.deleteByGameId(gameId);
            LOGGER.info("Snapshot deleted: gameId={}", gameId);
        } catch (Exception e) {
            LOGGER.warn("Failed to delete snapshot for gameId={}", gameId, e);
        }
    }

    public GameSession restoreSession(GameSnapshotResponse dto, GameMap gameMap) {
        GameSession session = new GameSession(gameMap);

        for (GameSnapshotResponse.RobotDto rDto : dto.robots) {
            Position startPos = new Position(rDto.startX, rDto.startY);
            Position currentPos = new Position(rDto.x, rDto.y);
            Direction facing = Direction.valueOf(rDto.direction);

            session.addPlayer(rDto.playerId, startPos, facing);
            Robot robot = session.getRobots().get(rDto.playerId);
            robot.moveTo(currentPos);
        }

        Map<String, PlayerMat> restoredMats = new HashMap<>();
        for (Map.Entry<String, GameSnapshotResponse.PlayerMatDto> entry : dto.playerMats.entrySet()) {
            GameSnapshotResponse.PlayerMatDto mDto = entry.getValue();
            PlayerMat mat = PlayerMat.restore(
                    toCards(mDto.drawPile),
                    toCards(mDto.discardPile),
                    toCards(mDto.hand),
                    List.of(),
                    false);
            restoredMats.put(entry.getKey(), mat);
        }

        session.restoreState(dto.round, dto.checkpoints, restoredMats);
        return session;
    }

    private Map<String, GameSnapshotResponse.PlayerMatDto> loadExistingSameRoundMats(UUID gameId, int round) {
        try {
            return snapshotRepository.findByGameId(gameId)
                    .map(entity -> objectMapper.readValue(entity.getSnapshotJson(), GameSnapshotResponse.class))
                    .filter(existing -> existing.version == GameSnapshotResponse.CURRENT_VERSION
                            && existing.round == round
                            && existing.playerMats != null)
                    .map(existing -> existing.playerMats)
                    .orElse(Map.of());
        } catch (Exception e) {
            return Map.of();
        }
    }

    private List<Card> toCards(List<String> names) {
        if (names == null)
            return List.of();
        return names.stream()
                .map(name -> Card.of(CardType.valueOf(name)))
                .toList();
    }

    private List<Card> toNullableCards(List<String> names) {
        if (names == null)
            return List.of();
        return names.stream()
                .map(name -> name == null ? null : Card.of(CardType.valueOf(name)))
                .toList();
    }
}
