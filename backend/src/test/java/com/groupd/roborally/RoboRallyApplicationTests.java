package com.groupd.roborally;

import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.service.MatchHistoryService;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.PublicRoomStatus;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.room.repository.JdbcFinishedPublicRoomRepository;
import com.groupd.roborally.room.service.DefaultPublicRoomService;
import com.groupd.roborally.room.service.RoomCoordinator;
import com.groupd.roborally.room.service.RoomService;
import com.groupd.roborally.room.service.PublicRoomService;
import com.groupd.roborally.support.TestBackend;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import jakarta.persistence.EntityManagerFactory;
import javax.sql.DataSource;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
class RoboRallyApplicationTests {

	@Autowired
	@Qualifier("gameDataSource")
	private DataSource gameDataSource;

	@Autowired
	@Qualifier("gameEntityManagerFactory")
	private EntityManagerFactory gameEntityManagerFactory;

	@Autowired
	private MatchHistoryService matchHistoryService;

	@Autowired
	private RoomService roomService;

	@Autowired
	private PublicRoomService publicRoomService;

	@BeforeEach
	void provisionGameSchemasForTest() {
		new ResourceDatabasePopulator(
				new ClassPathResource("db/schema-history.sql"),
				new ClassPathResource("db/schema-custom-maps.sql"),
				new ClassPathResource("db/schema-finished-public-rooms.sql")).execute(gameDataSource);
	}

	@Test
	void verifyContextLoads() {
	}

	@Test
	void gameHistoryTablesAreAvailableAfterManualProvisioning() throws Exception {
		assertEquals("none", gameEntityManagerFactory.getProperties().get("hibernate.hbm2ddl.auto"));
		try (var connection = gameDataSource.getConnection(); var statement = connection.createStatement()) {
			try (var matches = statement.executeQuery("SELECT COUNT(*) FROM matches")) {
				assertTrue(matches.next());
			}
			try (var players = statement.executeQuery("SELECT COUNT(*) FROM match_players")) {
				assertTrue(players.next());
			}
		}
	}

	@Test
	void finishedMatchIsCommittedAndReadableFromGameDatabase() {
		UUID gameId = UUID.randomUUID();
		String playerId = "history-test-" + gameId;
		RoomPlayer player = new RoomPlayer(playerId, "History Pilot", 1);
		GameRoom room = new GameRoom(gameId, "TEST01", playerId,
				List.of(player), RoomStatus.STARTED, true, "test-map");
		GameSession session = new GameSession(new GameMap(5, 5, List.of(), List.of()));
		session.addPlayer(playerId, new Position(0, 0), Direction.EAST);
		session.stop();

		matchHistoryService.recordMatch(room, session);

		var history = matchHistoryService.getPlayerMatchHistory(playerId);
		assertEquals(1, history.size());
		assertEquals(gameId, history.getFirst().matchId());
		assertEquals(playerId, history.getFirst().myResult().playerId());
	}

	@Test
	void finishedPublicRoomCanBeReadWithAFreshRoomServiceAndAnotherAccount() {
		GameRoom room = roomService.createRoom("Public Host", "public-host", false, 2);
		publicRoomService.setVisibility(room.gameId(), room.hostPlayerId(), true);
		publicRoomService.finishRoom(room);
		roomService.leaveRoom(room.gameId(), room.hostPlayerId());

		var afterRestart = new DefaultPublicRoomService(TestBackend.createRoomService(), new RoomCoordinator(), null,
				new JdbcFinishedPublicRoomRepository(gameDataSource));
		var archived = afterRestart.listPublicRooms("new-account").stream()
				.filter(entry -> entry.gameId().equals(room.gameId())).findFirst().orElseThrow();
		assertEquals("Public Host's battle room", archived.roomName());
		assertEquals(PublicRoomStatus.FINISHED, archived.status());
		assertEquals(archived, afterRestart.listPublicRooms(room.hostPlayerId()).stream()
				.filter(entry -> entry.gameId().equals(room.gameId())).findFirst().orElseThrow());
	}

}
