package com.groupd.roborally.game.repository;


import com.groupd.roborally.game.entity.MatchRecordEntity;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface MatchRecordRepository extends JpaRepository<MatchRecordEntity, UUID> {

    // US48: the deleted player's rows in match history become an anonymous "Deleted user"
    @Modifying
    @Query("""
            UPDATE MatchPlayerEntity p
            SET p.playerId = :deletedId, p.playerName = :deletedName, p.avatarId = null, p.robotName = null
            WHERE p.playerId = :playerId
            """)
    int anonymisePlayer(@Param("playerId") String playerId,
                        @Param("deletedId") String deletedId,
                        @Param("deletedName") String deletedName);

    // US48: matches the deleted player won keep their winner, but anonymously.
    @Modifying
    @Query("""
            UPDATE MatchRecordEntity m
            SET m.winnerPlayerId = :deletedId, m.winnerPlayerName = :deletedName
            WHERE m.winnerPlayerId = :playerId
            """)
    int anonymiseWinner(@Param("playerId") String playerId,
                        @Param("deletedId") String deletedId,
                        @Param("deletedName") String deletedName);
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
