package com.groupd.roborally.maps.service;

import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.entity.CustomMapEntity;
import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.repository.CustomMapJpaRepository;
import com.groupd.roborally.maps.validation.MapLayoutValidator;
import com.groupd.roborally.room.model.GameRoom;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class CustomMapService {
    public static final int MAX_MAPS = 5;
    private static final int MAX_BOARDS = 10;
    private static final int MAX_NAME_LENGTH = 60;

    private final CustomMapJpaRepository repository;
    private final ObjectMapper mapper;

    public CustomMapService(CustomMapJpaRepository repository, ObjectMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    public List<MapLayout> getOwnedLayouts(String ownerId) {
        return repository.findByOwnerIdOrderByCreatedAtAsc(ownerId).stream().map(this::deserialize).toList();
    }

    public Optional<MapLayout> findLayout(String mapId) {
        return repository.findById(mapId).map(this::deserialize);
    }

    public boolean isOwnedBy(String mapId, String ownerId) {
        return repository.findById(mapId).map(entity -> entity.getOwnerId().equals(ownerId)).orElse(false);
    }

    @Transactional("gameTransactionManager")
    public MapLayout create(String ownerId, MapLayout uploaded) {
        if (repository.countByOwnerId(ownerId) >= MAX_MAPS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You can save at most five custom maps.");
        }

        String name = uploaded.name() == null ? "" : uploaded.name().strip();
        if (name.isEmpty() || name.codePointCount(0, name.length()) > MAX_NAME_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Map name must contain 1 to 60 characters.");
        }
        if (uploaded.boards() == null || uploaded.boards().size() > MAX_BOARDS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A custom map can contain at most ten boards.");
        }

        String mapId = "custom-" + UUID.randomUUID();
        MapLayout normalized = new MapLayout(mapId, name, uploaded.boards());
        validate(normalized);
        try {
            repository.save(new CustomMapEntity(mapId, ownerId, name, mapper.writeValueAsString(normalized), Instant.now()));
            return normalized;
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The custom map could not be saved.", exception);
        }
    }

    @Transactional("gameTransactionManager")
    public void delete(String ownerId, String mapId) {
        CustomMapEntity entity = repository.findById(mapId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom map not found."));
        if (!entity.getOwnerId().equals(ownerId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom map not found.");
        }
        repository.delete(entity);
    }

    public MapLayout getOwned(String ownerId, String mapId) {
        if (!isOwnedBy(mapId, ownerId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom map not found.");
        }
        return findLayout(mapId).orElseThrow();
    }

    private void validate(MapLayout layout) {
        List<String> errors = new java.util.ArrayList<>(MapLayoutValidator.validate(layout));
        long startingSpawns = layout.boards().stream()
                .filter(board -> board.kind() == BoardKind.START)
                .flatMap(board -> board.tiles().stream())
                .filter(Tile::isSpawnPoint)
                .count();
        if (startingSpawns < GameRoom.MIN_PLAYERS) {
            errors.add("The start board needs at least " + GameRoom.MIN_PLAYERS + " starting spawn points.");
        }
        var checkpoints = new java.util.ArrayList<Integer>();
        for (var board : layout.boards()) {
            for (Tile tile : board.tiles()) {
                if (tile.occupyingPlayerId() != null) errors.add("Tiles cannot contain an occupying player.");
                if (tile.checkpointNumber() != null && tile.checkpointNumber() < 1) errors.add("Checkpoint numbers must be positive.");
                if (tile.checkpointNumber() != null) checkpoints.add(tile.checkpointNumber());
                if (tile.laser() != null && (tile.laser().beams() < 1 || tile.laser().beams() > 3)) errors.add("Laser beams must be between 1 and 3.");
                if (tile.conveyor() != null && tile.conveyor().direction() == null) errors.add("Conveyors need a direction.");
                if (tile.pushPanel() != null && tile.pushPanel().activeRegisters().stream().anyMatch(register -> register < 1 || register > 5)) {
                    errors.add("Push-panel registers must be between 1 and 5.");
                }
                if (tile.pushPanel() != null && tile.pushPanel().direction() == null) errors.add("Push panels need a direction.");
            }
        }
        checkpoints.sort(Integer::compareTo);
        if (checkpoints.isEmpty()) errors.add("A playable custom map needs at least one checkpoint.");
        for (int index = 0; index < checkpoints.size(); index++) {
            if (checkpoints.get(index) != index + 1) {
                errors.add("Checkpoint numbers must be unique and consecutive from 1.");
                break;
            }
        }
        if (!errors.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, String.join(" ", errors));
        try {
            GameMap.createFromLayout(layout);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, exception.getMessage(), exception);
        }
    }

    private MapLayout deserialize(CustomMapEntity entity) {
        try {
            return mapper.readValue(entity.getLayoutJson(), MapLayout.class);
        } catch (RuntimeException exception) {
            throw new IllegalStateException("Stored custom map is invalid: " + entity.getMapId(), exception);
        }
    }
}
