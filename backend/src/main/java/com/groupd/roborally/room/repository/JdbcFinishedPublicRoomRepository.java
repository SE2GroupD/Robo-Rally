package com.groupd.roborally.room.repository;

import com.groupd.roborally.room.model.PublicRoom;
import com.groupd.roborally.room.model.PublicRoomStatus;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import javax.sql.DataSource;
import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;

@Repository
public class JdbcFinishedPublicRoomRepository implements FinishedPublicRoomRepository {
    private final JdbcTemplate jdbc;

    public JdbcFinishedPublicRoomRepository(@Qualifier("gameDataSource") DataSource dataSource) {
        this.jdbc = new JdbcTemplate(dataSource);
    }

    @Override
    public void save(Finish finish) {
        PublicRoom room = finish.room();
        try {
            jdbc.update("""
                    INSERT INTO public.finished_public_rooms
                        (game_id, room_name, host_player_name, player_count, capacity, finished_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, room.gameId(), room.roomName(), room.hostPlayerName(), room.playerCount(),
                    room.capacity(), Timestamp.from(finish.finishedAt()));
        } catch (DuplicateKeyException alreadyRecorded) {
            // Retrying a finish keeps the originally recorded summary and finish time.
        }
    }

    @Override
    public List<PublicRoom> findRecent(int limit) {
        return jdbc.query("""
                SELECT game_id, room_name, host_player_name, player_count, capacity
                FROM public.finished_public_rooms
                ORDER BY finished_at DESC, game_id DESC
                LIMIT ?
                """, (rs, row) -> new PublicRoom(rs.getObject("game_id", UUID.class), rs.getString("room_name"),
                rs.getString("host_player_name"), rs.getInt("player_count"), rs.getInt("capacity"),
                PublicRoomStatus.FINISHED, false), limit);
    }

    @Override
    public boolean exists(UUID gameId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM public.finished_public_rooms WHERE game_id = ?)", Boolean.class, gameId));
    }

    @Override
    public int anonymiseHost(String playerId, String replacementName) {
        // Only the host's name is stored, so find it through the player's own row in the same match.
        // Room names are "<host>'s battle room", so the name is replaced there too.
        return jdbc.update("""
                UPDATE public.finished_public_rooms
                SET room_name = REPLACE(CAST(room_name AS VARCHAR), CAST(host_player_name AS VARCHAR), ?),
                    host_player_name = ?
                WHERE EXISTS (
                    SELECT 1 FROM public.match_players mp
                    WHERE mp.match_id = finished_public_rooms.game_id
                      AND mp.player_id = ?
                      AND mp.player_name = CAST(finished_public_rooms.host_player_name AS VARCHAR))
                """, replacementName, replacementName, playerId);
    }
}
