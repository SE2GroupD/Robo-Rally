package com.example.demo.game.application;

import com.example.demo.room.application.RoomService;

import com.example.demo.game.api.AntennaDto;
import com.example.demo.game.api.BoardStateDto;
import com.example.demo.game.api.ProgramRegisterDto;
import com.example.demo.game.api.RobotStepDto;
import com.example.demo.game.domain.GameBoard;
import com.example.demo.game.domain.GameSession;
import com.example.demo.game.domain.CardType;
import com.example.demo.game.domain.Direction;
import com.example.demo.room.domain.GameRoom;
import com.example.demo.game.domain.Position;
import com.example.demo.room.domain.RoomPlayer;
import com.example.demo.room.domain.RoomStatus;
import com.example.demo.game.domain.Tile;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The replay lists robots in the order they played: the antenna's order, not the order players joined in. */
class GameServicePriorityTests {

    private final UUID gameId = UUID.randomUUID();
    private final ProgramRegisterDto moveOne = new ProgramRegisterDto(List.of(
            CardType.MOVE_1, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP, CardType.POWER_UP));
    private GameServiceImpl games;

    @BeforeEach
    void setUp() {
        RoomService rooms = mock(RoomService.class);
        GameRoom room = new GameRoom(gameId, "ABC234", "host",
                List.of(new RoomPlayer("host", "Host", 1), new RoomPlayer("guest", "Guest", 2)), RoomStatus.STARTED);
        when(rooms.getRoom(gameId, "host")).thenReturn(room);
        when(rooms.getRoom(gameId, "guest")).thenReturn(room);

        GameSession session = new GameSession(new GameBoard(8, 8, List.of(Tile.antenna(0, 4)), List.of()));
        session.addPlayer("host", new Position(1, 7), Direction.EAST);   // joined first, 1 + 3 = 4 spaces away
        session.addPlayer("guest", new Position(1, 5), Direction.EAST);  // joined second, 1 + 1 = 2 spaces away
        session.getDeck("host").getCurrentHand().addAll(moveOne.registers());
        session.getDeck("guest").getCurrentHand().addAll(moveOne.registers());

        games = new GameServiceImpl(rooms, org.mockito.Mockito.mock(GameEventPublisher.class));
        ReflectionTestUtils.setField(games, "sessions", new ConcurrentHashMap<>(Map.of(gameId, session)));
    }

    @Test
    void theRobotClosestToTheAntennaPlaysFirstEvenIfItsPlayerJoinedLast() {
        games.submitPlayerRegisters(gameId, "host", moveOne);
        games.submitPlayerRegisters(gameId, "guest", moveOne);

        BoardStateDto state = games.getBoardState(gameId, "host");
        List<String> register1 = state.lastResolution().steps().getFirst()   // register 1
                .phases().getFirst()                                          // its CARD phase
                .robots().stream().map(RobotStepDto::playerId).toList();

        assertEquals(List.of("guest", "host"), register1);
    }

    @Test
    void theBoardStateTellsTheFrontendWhereTheAntennaIsAndWhichWayItFaces() {
        assertEquals(new AntennaDto(0, 4, Direction.EAST), games.getBoardState(gameId, "host").antenna());
    }
}
