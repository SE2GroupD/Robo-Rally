package com.groupd.roborally.game.repository;

import com.groupd.roborally.game.entity.CustomMapEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CustomMapJpaRepository extends JpaRepository<CustomMapEntity, String> {
    List<CustomMapEntity> findByOwnerIdOrderByCreatedAtAsc(String ownerId);
    long countByOwnerId(String ownerId);
}
