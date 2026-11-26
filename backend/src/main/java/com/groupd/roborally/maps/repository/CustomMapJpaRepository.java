package com.groupd.roborally.maps.repository;

import com.groupd.roborally.maps.entity.CustomMapEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CustomMapJpaRepository extends JpaRepository<CustomMapEntity, String> {
    List<CustomMapEntity> findByOwnerIdOrderByCreatedAtAsc(String ownerId);
    long countByOwnerId(String ownerId);
}
