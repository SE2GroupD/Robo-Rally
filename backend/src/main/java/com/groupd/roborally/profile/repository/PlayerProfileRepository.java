package com.groupd.roborally.profile.repository;

import com.groupd.roborally.profile.entity.PlayerProfileEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlayerProfileRepository extends JpaRepository<PlayerProfileEntity, String> {
}
