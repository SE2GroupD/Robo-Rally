package com.groupd.roborally.game.repository;

import com.groupd.roborally.game.entity.GameSnapshotEntity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GameSnapshotRepository {
    Optional<GameSnapshotEntity> findByGameId(UUID gameId);
    void save(GameSnapshotEntity entity);
    void deleteByGameId(UUID gameId);
    List<GameSnapshotEntity> findAll();
}
