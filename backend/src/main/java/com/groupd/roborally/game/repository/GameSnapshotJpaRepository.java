package com.groupd.roborally.game.repository;

import com.groupd.roborally.game.entity.GameSnapshotEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface GameSnapshotJpaRepository extends JpaRepository<GameSnapshotEntity, UUID> {
}
