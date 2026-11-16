package com.groupd.roborally.game.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.game.repository.GameSessionRepository;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;

import com.groupd.roborally.game.service.engine.GameEngine;

import com.groupd.roborally.room.service.RoomService;

import com.groupd.roborally.game.dto.response.AntennaResultResponse;
import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.RobotActionSnapshot;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.game.model.Tile;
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
        session.getPlayerMat("host").getCurrentHand().addAll(Card.allOf(moveOne.registers()));
        session.getPlayerMat("guest").getCurrentHand().addAll(Card.allOf(moveOne.registers()));

        games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine(), COORDINATOR);
        ((GameSessionRepository) ReflectionTestUtils.getField(games, "sessionRepository")).save(gameId, session);
    }

    @Test
    void verifyTheRobotClosestToTheAntennaPlaysFirstEvenIfItsPlayerJoinedLast() {
        games.submitPlayerRegisters(gameId, "host", moveOne);
        games.submitPlayerRegisters(gameId, "guest", moveOne);

        GameStateResultResponse state = games.getGameState(gameId, "host");
        List<String> register1 = state.lastResolution().steps().getFirst()   // register 1
                .phases().getFirst()                                          // its CARD phase
                .robots().stream().map(RobotActionSnapshot::playerId).toList();

        assertEquals(List.of("guest", "host"), register1);
    }

    @Test
    void verifyTheBoardStateTellsTheFrontendWhereTheAntennaIsAndWhichWayItFaces() {
        assertEquals(new AntennaResultResponse(0, 4, Direction.EAST), games.getGameState(gameId, "host").antenna());
    }
}
