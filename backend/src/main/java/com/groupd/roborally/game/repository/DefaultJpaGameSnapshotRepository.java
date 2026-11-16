package com.groupd.roborally.game.repository;

import com.groupd.roborally.game.entity.GameSnapshotEntity;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class DefaultJpaGameSnapshotRepository implements GameSnapshotRepository {

    private final GameSnapshotJpaRepository jpa;

    public DefaultJpaGameSnapshotRepository(GameSnapshotJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<GameSnapshotEntity> findByGameId(UUID gameId) {
        return jpa.findById(gameId);
    }

    @Override
    @Transactional("gameTransactionManager")
    public void save(GameSnapshotEntity entity) {
        jpa.save(entity);
    }

    @Override
    @Transactional("gameTransactionManager")
    public void deleteByGameId(UUID gameId) {
        jpa.deleteById(gameId);
    }

    @Override
    public List<GameSnapshotEntity> findAll() {
        return jpa.findAll();
    }
}
