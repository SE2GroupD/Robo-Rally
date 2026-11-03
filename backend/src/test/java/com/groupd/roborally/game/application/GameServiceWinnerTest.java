package com.groupd.roborally.game.application;

import com.groupd.roborally.game.infrastructure.InMemoryGameSessionRepository;

import com.groupd.roborally.game.domain.GameEngine;

import com.groupd.roborally.room.application.RoomService;

import com.groupd.roborally.game.application.ProgramSubmission;
import com.groupd.roborally.game.domain.GameMap;
import com.groupd.roborally.game.domain.GameSession;
import com.groupd.roborally.game.domain.CardType;
import com.groupd.roborally.game.domain.Conveyor;
import com.groupd.roborally.game.domain.Direction;
import com.groupd.roborally.room.domain.GameRoom;
import com.groupd.roborally.game.domain.GearRotation;
import com.groupd.roborally.game.domain.Position;
import com.groupd.roborally.game.domain.ActivationStep;
import com.groupd.roborally.room.domain.RoomPlayer;
import com.groupd.roborally.room.domain.RoomStatus;
import com.groupd.roborally.game.domain.Tile;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class GameServiceWinnerTest {

    private final UUID gameId = UUID.randomUUID();
    private final String playerId = "pilot";
    private final ProgramSubmission program = new ProgramSubmission(List.of(
            CardType.POWER_UP, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1, CardType.MOVE_1));

    private GameApplicationService gameOn(GameMap board) {
        RoomService rooms = mock(RoomService.class);
        GameRoom room = new GameRoom(gameId, "ABC234", playerId,
                List.of(new RoomPlayer(playerId, "Pilot", 3)), RoomStatus.STARTED);
        when(rooms.getRoom(gameId, playerId)).thenReturn(room);
        GameSession session = new GameSession(board);
        session.addPlayer(playerId, new Position(0, 0), Direction.EAST);
        session.getPlayerMat(playerId).getCurrentHand().addAll(program.registers());
        GameApplicationService games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine());
        ((GameSessionRepository) ReflectionTestUtils.getField(games, "sessionRepository")).save(gameId, session);
        return games;
    }

    @Test
    void verifyFinalCheckpointIsClaimedAfterGearsAndStopsLaterRegistersAndProgramming() {
        Tile checkpoint = new Tile(0, 0, false, null, false, false,
                GearRotation.CLOCKWISE, null, 1, null);
        GameApplicationService games = gameOn(new GameMap(5, 1, List.of(checkpoint), List.of()));

        games.submitPlayerRegisters(gameId, playerId, program);

        var state = games.getGameState(gameId, playerId);
        assertEquals(playerId, state.winner().playerId());
        assertEquals(List.of(1), state.checkpointProgress().getFirst().completedCheckpoints());
        assertEquals(Direction.SOUTH, state.robots().getFirst().direction());
        assertEquals(1, state.lastResolution().steps().size());
        assertEquals(ActivationStep.GEAR, state.lastResolution().steps().getFirst().phases().getLast().phase());
        assertThrows(IllegalStateException.class, () -> games.getPlayerHand(gameId, playerId));
        assertThrows(IllegalStateException.class, () -> games.submitPlayerRegisters(gameId, playerId, program));
        assertEquals(state, games.getGameState(gameId, playerId));
    }

    @Test
    void verifyConveyorMovingRobotOffCheckpointPreventsPrematureWin() {
        Tile checkpoint = new Tile(0, 0, false, null, false, false,
                null, new Conveyor(Direction.EAST), 1, null);
        GameApplicationService games = gameOn(new GameMap(6, 1, List.of(checkpoint), List.of()));

        games.submitPlayerRegisters(gameId, playerId, program);

        var state = games.getGameState(gameId, playerId);
        assertNull(state.winner());
        assertEquals(List.of(), state.checkpointProgress().getFirst().completedCheckpoints());
        assertEquals(5, state.lastResolution().steps().size());
        assertEquals(5, state.robots().getFirst().x());
    }

    @Test
    void verifyConveyorCanCarryRobotOntoFinalCheckpoint() {
        GameApplicationService games = gameOn(new GameMap(6, 1, List.of(
                Tile.createConveyorTile(0, 0, new Conveyor(Direction.EAST)),
                Tile.createCheckpoint(1, 0, 1)), List.of()));

        games.submitPlayerRegisters(gameId, playerId, program);

        var state = games.getGameState(gameId, playerId);
        assertEquals(playerId, state.winner().playerId());
        assertEquals(1, state.robots().getFirst().x());
        assertEquals(1, state.lastResolution().steps().size());
        assertEquals(ActivationStep.BELT, state.lastResolution().steps().getFirst().phases().getLast().phase());
    }
}
