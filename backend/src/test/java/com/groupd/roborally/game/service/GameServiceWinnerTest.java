package com.groupd.roborally.game.service;

import static com.groupd.roborally.support.TestBackend.COORDINATOR;

import com.groupd.roborally.game.repository.GameSessionRepository;
import com.groupd.roborally.game.messaging.GameEventPublisher;
import com.groupd.roborally.game.repository.InMemoryGameSessionRepository;

import com.groupd.roborally.game.service.engine.GameEngine;

import com.groupd.roborally.room.service.RoomService;

import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Conveyor;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.game.model.GearRotation;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import com.groupd.roborally.game.model.Tile;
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
        session.getPlayerMat(playerId).getCurrentHand().addAll(Card.allOf(program.registers()));
        GameApplicationService games = new GameApplicationService(rooms, org.mockito.Mockito.mock(GameEventPublisher.class), new InMemoryGameSessionRepository(), new GameEngine(), COORDINATOR);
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

        var claim = state.lastResolution().steps().getFirst().phases().stream()
                .filter(phase -> !phase.checkpointEvents().isEmpty())
                .findFirst().orElseThrow();
        assertEquals(ActivationStep.GEAR, claim.phase());
        assertEquals(1, claim.checkpointEvents().getFirst().checkpointNumber());

        assertEquals(1, state.matchReplay().size());
        var replayClaim = state.matchReplay().getFirst().steps().getFirst().phases().stream()
                .filter(phase -> !phase.checkpointEvents().isEmpty())
                .findFirst().orElseThrow();
        assertEquals(1, replayClaim.checkpointEvents().getFirst().checkpointNumber());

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
        assertEquals(1, state.matchReplay().size());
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

        var claim = state.lastResolution().steps().getFirst().phases().stream()
                .filter(phase -> !phase.checkpointEvents().isEmpty())
                .findFirst().orElseThrow();
        assertEquals(ActivationStep.GEAR, claim.phase());
        assertEquals(1, claim.checkpointEvents().getFirst().checkpointNumber());
    }
}
