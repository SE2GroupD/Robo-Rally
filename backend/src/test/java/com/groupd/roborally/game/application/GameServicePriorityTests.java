package com.groupd.roborally.game.application;

import com.groupd.roborally.game.infrastructure.InMemoryGameSessionRepository;

import com.groupd.roborally.game.domain.GameEngine;

import com.groupd.roborally.room.application.RoomService;

import com.groupd.roborally.game.application.AntennaResultDto;
import com.groupd.roborally.game.application.GameStateResultDto;
import com.groupd.roborally.game.application.ProgramSubmission;
import com.groupd.roborally.game.domain.RobotActionSnapshot;
import com.groupd.roborally.game.domain.GameMap;
import com.groupd.roborally.game.domain.GameSession;
import com.groupd.roborally.game.domain.CardType;
import com.groupd.roborally.game.domain.Direction;
import com.groupd.roborally.room.domain.GameRoom;
import com.groupd.roborally.game.domain.Position;
import com.groupd.roborally.room.domain.RoomPlayer;
import com.groupd.roborally.room.domain.RoomStatus;
import com.groupd.roborally.game.domain.Tile;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The replay lists robots in the order they played: the antenna's order, not the order players joined in. */
class GameServicePriorityTests {

    private final UUID gameId = UUID.randomUUID();
    private final ProgramSubmission moveOne = new ProgramSubmission(List.of(
            CardType.MOVE_1, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP));
    private GameApplicationService games;

    @BeforeEach
    void setUp() {
        RoomService rooms = mock(RoomService.class);
        GameRoom room = new GameRoom(gameId, "ABC234", "host",
                List.of(new RoomPlayer("host", "Host", 1), new RoomPlayer("guest", "Guest", 2)), RoomStatus.STARTED);
        when(rooms.getRoom(gameId, "host")).thenReturn(room);
        when(rooms.getRoom(gameId, "guest")).thenReturn(room);

        GameSession session = new GameSession(new GameMap(8, 8, List.of(Tile.createAntenna(0, 4)), List.of()));
        session.addPlayer("host", new Position(1, 7), Direction.EAST);   // joined first, 1 + 3 = 4 spaces away
        session.addPlayer("guest", new Position(1, 5), Direction.EAST);  // joined second, 1 + 1 = 2 spaces away
        session.getPlayerMat("host").getCurrentHand().addAll(moveOne.registers());
        session.getPlayerMat("guest").getCurrentHand().addAll(moveOne.registers());

        games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine());
        ((GameSessionRepository) ReflectionTestUtils.getField(games, "sessionRepository")).save(gameId, session);
    }

    @Test
    void verifyTheRobotClosestToTheAntennaPlaysFirstEvenIfItsPlayerJoinedLast() {
        games.submitPlayerRegisters(gameId, "host", moveOne);
        games.submitPlayerRegisters(gameId, "guest", moveOne);

        GameStateResultDto state = games.getGameState(gameId, "host");
        List<String> register1 = state.lastResolution().steps().getFirst()   // register 1
                .phases().getFirst()                                          // its CARD phase
                .robots().stream().map(RobotActionSnapshot::playerId).toList();

        assertEquals(List.of("guest", "host"), register1);
    }

    @Test
    void verifyTheBoardStateTellsTheFrontendWhereTheAntennaIsAndWhichWayItFaces() {
        assertEquals(new AntennaResultDto(0, 4, Direction.EAST), games.getGameState(gameId, "host").antenna());
    }
}
