package com.groupd.roborally.account;

import com.groupd.roborally.account.service.AccountService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.ActiveProfiles;

import javax.sql.DataSource;
import java.util.UUID;

import static com.groupd.roborally.account.service.DefaultAccountService.DELETED_PLAYER_ID;
import static com.groupd.roborally.account.service.DefaultAccountService.DELETED_PLAYER_NAME;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
class AccountDeletionIntegrationTests {

    private static final String INSERT_MATCH_PLAYER = """
            INSERT INTO match_players (match_id, player_id, player_name, avatar_id, robot_name,
                                       final_rank, completed_checkpoints, winner)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?)
            """;

    @Autowired
    @Qualifier("gameDataSource")
    private DataSource gameDataSource;

    @Autowired
    @Qualifier("authDataSource")
    private DataSource authDataSource;

    @Autowired
    private AccountService accountService;

    private JdbcTemplate game;
    private JdbcTemplate auth;

    // Fresh IDs for every test, because all tests in a run share the same in-memory databases.
    private final String leaver = UUID.randomUUID().toString();
    private final String teammate = UUID.randomUUID().toString();
    private final UUID matchId = UUID.randomUUID();

    @BeforeEach
    void oneFinishedPublicMatchWonByTheLeaver() {
        new ResourceDatabasePopulator(new ClassPathResource("db/schema-history.sql"),
                new ClassPathResource("db/schema-finished-public-rooms.sql"),
                new ClassPathResource("db/schema-profile.sql")).execute(gameDataSource);
        game = new JdbcTemplate(gameDataSource);
        auth = new JdbcTemplate(authDataSource);

        // Stand-in for Neon's auth table, with only the columns the deletion needs.
        auth.execute("CREATE SCHEMA IF NOT EXISTS neon_auth");
        auth.execute("CREATE TABLE IF NOT EXISTS neon_auth.\"user\" (id UUID PRIMARY KEY, email VARCHAR(255))");
        auth.update("INSERT INTO neon_auth.\"user\" (id, email) VALUES (?, ?)", UUID.fromString(leaver), "leaver@test.dk");
        auth.update("INSERT INTO neon_auth.\"user\" (id, email) VALUES (?, ?)", UUID.fromString(teammate), "mate@test.dk");

        game.update("""
                INSERT INTO matches (id, room_code, rounds, total_checkpoints, status, winner_player_id, winner_player_name)
                VALUES (?, 'ABC234', 5, 3, 'COMPLETED', ?, 'Leaver')
                """, matchId, leaver);
        game.update(INSERT_MATCH_PLAYER, matchId, leaver, "Leaver", 2, "Zoom Bot", 1, true);
        game.update(INSERT_MATCH_PLAYER, matchId, teammate, "Teammate", 4, "Twonky", 2, false);
        game.update("""
                INSERT INTO finished_public_rooms (game_id, room_name, host_player_name, player_count, capacity, finished_at)
                VALUES (?, 'Leaver''s battle room', 'Leaver', 2, 4, CURRENT_TIMESTAMP)
                """, matchId);
        game.update("INSERT INTO player_profiles (player_id, avatar_id, bio) VALUES (?, 3, 'Hi')", leaver);
    }

    @Test
    void theirMatchRowAndTheirWinBecomeDeletedUser() {
        accountService.deleteAccountData(leaver);

        var row = game.queryForMap(
                "SELECT player_id, player_name, avatar_id, robot_name FROM match_players WHERE match_id = ? AND final_rank = 1",
                matchId);
        assertEquals(DELETED_PLAYER_ID, row.get("player_id"));
        assertEquals(DELETED_PLAYER_NAME, row.get("player_name"));
        assertNull(row.get("avatar_id"));
        assertNull(row.get("robot_name"));

        var match = game.queryForMap("SELECT winner_player_id, winner_player_name FROM matches WHERE id = ?", matchId);
        assertEquals(DELETED_PLAYER_ID, match.get("winner_player_id"));
        assertEquals(DELETED_PLAYER_NAME, match.get("winner_player_name"));
    }

    @Test
    void theOtherPlayerInTheMatchIsUntouched() {
        accountService.deleteAccountData(leaver);

        var row = game.queryForMap(
                "SELECT player_id, player_name, avatar_id, robot_name FROM match_players WHERE match_id = ? AND final_rank = 2",
                matchId);
        assertEquals(teammate, row.get("player_id"));
        assertEquals("Teammate", row.get("player_name"));
        assertEquals(4, row.get("avatar_id"));
        assertEquals("Twonky", row.get("robot_name"));
        assertEquals(1, auth.queryForObject("SELECT COUNT(*) FROM neon_auth.\"user\" WHERE id = ?",
                Integer.class, UUID.fromString(teammate)));
    }

    @Test
    void publicRoomsTheyHostedNoLongerShowTheirName() {
        accountService.deleteAccountData(leaver);

        assertEquals(DELETED_PLAYER_NAME, game.queryForObject(
                "SELECT host_player_name FROM finished_public_rooms WHERE game_id = ?", String.class, matchId));
        assertEquals("Deleted user's battle room", game.queryForObject(
                "SELECT room_name FROM finished_public_rooms WHERE game_id = ?", String.class, matchId));
    }

    @Test
    void theirProfileAndLoginAreGone() {
        accountService.deleteAccountData(leaver);

        assertEquals(0, game.queryForObject(
                "SELECT COUNT(*) FROM player_profiles WHERE player_id = ?", Integer.class, leaver));
        assertEquals(0, auth.queryForObject(
                "SELECT COUNT(*) FROM neon_auth.\"user\" WHERE id = ?", Integer.class, UUID.fromString(leaver)));
    }

    @Test
    void ifTheLoginCannotBeDeletedNothingElseChanges() {
        // Simulates Neon failing: without its table, deleting the login throws.
        auth.execute("DROP TABLE neon_auth.\"user\"");

        assertThrows(DataAccessException.class, () -> accountService.deleteAccountData(leaver));

        assertEquals("Leaver", game.queryForObject(
                "SELECT player_name FROM match_players WHERE match_id = ? AND final_rank = 1", String.class, matchId));
        assertEquals(leaver, game.queryForObject(
                "SELECT winner_player_id FROM matches WHERE id = ?", String.class, matchId));
        assertEquals("Leaver", game.queryForObject(
                "SELECT host_player_name FROM finished_public_rooms WHERE game_id = ?", String.class, matchId));
        assertEquals(1, game.queryForObject(
                "SELECT COUNT(*) FROM player_profiles WHERE player_id = ?", Integer.class, leaver));
    }
}