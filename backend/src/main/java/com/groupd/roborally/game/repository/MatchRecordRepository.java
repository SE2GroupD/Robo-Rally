package com.groupd.roborally.game.repository;

import com.groupd.roborally.game.entity.MatchRecordEntity;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface MatchRecordRepository extends JpaRepository<MatchRecordEntity, UUID> {

    @EntityGraph(attributePaths = {"players"})
    @Query("""
        SELECT DISTINCT m
        FROM MatchRecordEntity m
        WHERE EXISTS (
            SELECT p.id
            FROM MatchPlayerEntity p
            WHERE p.match = m
            AND p.playerId = :playerId
        )
        ORDER BY m.playedAt DESC
        """)
    List<MatchRecordEntity> findMatchesByPlayerIdWithPlayers(
            @Param("playerId") String playerId);
}
