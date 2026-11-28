package com.groupd.roborally.maps.service;

import com.groupd.roborally.config.BoardJsonMapperConfigurer;
import com.groupd.roborally.game.model.Tile;
import com.groupd.roborally.maps.model.BoardKind;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.model.PlacedBoard;
import com.groupd.roborally.maps.repository.CustomMapJpaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.Objects;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;

class CustomMapServiceTests {
    private final JsonMapper mapper = BoardJsonMapperConfigurer.configure(JsonMapper.builder(), true)
            .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .build();
    private final CustomMapService service = new CustomMapService(mock(CustomMapJpaRepository.class), mapper);

    @Test
    void requiresTwoStartingSpawnPointsWhenUploading() {
        var template = mapper.readValue(Objects.requireNonNull(getClass().getResourceAsStream("/custom-map-template.json")),
                MapLayout.class);
        var error = assertThrows(ResponseStatusException.class, () -> service.create("owner", withSpawnCount(template, 1)));
        assertEquals(400, error.getStatusCode().value());
        assertEquals("The start board needs at least 2 starting spawn points.", error.getReason());
        assertDoesNotThrow(() -> service.create("owner", withSpawnCount(template, 2)));
    }

    private static MapLayout withSpawnCount(MapLayout template, int count) {
        var boards = template.boards().stream().map(board -> {
            if (board.kind() != BoardKind.START) return board;
            var tiles = new ArrayList<>(board.tiles().stream().filter(tile -> !tile.isSpawnPoint()).toList());
            tiles.addAll(board.tiles().stream().filter(Tile::isSpawnPoint).limit(count).toList());
            return new PlacedBoard(board.boardId(), board.kind(), board.x(), board.y(), board.rotation(), tiles);
        }).toList();
        return new MapLayout(template.mapId(), template.name(), boards);
    }
}
