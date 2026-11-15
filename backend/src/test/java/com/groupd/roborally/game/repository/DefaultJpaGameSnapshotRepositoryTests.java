package com.groupd.roborally.game.repository;

import com.groupd.roborally.game.entity.GameSnapshotEntity;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DefaultJpaGameSnapshotRepositoryTests {

    private final GameSnapshotJpaRepository jpa = mock(GameSnapshotJpaRepository.class);
    private final DefaultJpaGameSnapshotRepository repository = new DefaultJpaGameSnapshotRepository(jpa);

    @Test
    void delegatesCrudOperationsToJpaRepositoryAndPreservesEntityFields() {
        UUID gameId = UUID.randomUUID();
        Instant now = Instant.now();

        GameSnapshotEntity entity = new GameSnapshotEntity();
        entity.setGameId(gameId);
        entity.setVersion(1);
        entity.setSnapshotJson("{\"version\":1}");
        entity.setSavedAt(now);

        assertEquals(gameId, entity.getGameId());
        assertEquals(1, entity.getVersion());
        assertEquals("{\"version\":1}", entity.getSnapshotJson());
        assertEquals(now, entity.getSavedAt());

        when(jpa.findById(gameId)).thenReturn(Optional.of(entity));
        when(jpa.findAll()).thenReturn(List.of(entity));

        repository.save(entity);
        verify(jpa).save(entity);

        assertEquals(Optional.of(entity), repository.findByGameId(gameId));
        assertEquals(List.of(entity), repository.findAll());

        repository.deleteByGameId(gameId);
        verify(jpa).deleteById(gameId);
    }
}
