package com.groupd.roborally.game.service;

import com.groupd.roborally.game.entity.MatchPlayerEntity;
import com.groupd.roborally.game.entity.MatchRecordEntity;
import com.groupd.roborally.game.model.*;
import com.groupd.roborally.game.repository.MatchRecordRepository;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;
import com.groupd.roborally.room.model.RoomStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class MatchHistoryServiceTests {

    private MatchRecordRepository repository;
    private DefaultMatchHistoryService service;

    @BeforeEach
    void setUp() {
        repository = mock(MatchRecordRepository.class);
        service = new DefaultMatchHistoryService(repository);
    }

    @Test
    void recordsMatchSuccessfullyWithCalculatedRanks() {
        UUID gameId = UUID.randomUUID();
        RoomPlayer p1 = new RoomPlayer("pilot-1", "Ada", 1, new Position(0, 0), "Twonky");
        RoomPlayer p2 = new RoomPlayer("pilot-2", "Bob", 2, new Position(0, 1), "Smash Bot");
        GameRoom room = new GameRoom(gameId, "ABCDEF", "pilot-1", List.of(p1, p2), RoomStatus.STARTED, false, "risky-crossing");

        GameMap gameMap = mock(GameMap.class);
        when(gameMap.getLayout()).thenReturn(new MapLayout("risky-crossing", "Risky Crossing", List.of()));
        when(gameMap.getFinalCheckpointNumber()).thenReturn(3);

        GameSession session = mock(GameSession.class);
        when(session.getGameMap()).thenReturn(gameMap);
        when(session.getRound()).thenReturn(4);
        when(session.hasWinner()).thenReturn(true);
        when(session.getWinnerPlayerId()).thenReturn("pilot-1");
        when(session.getCompletedCheckpointsFor("pilot-1")).thenReturn(List.of(1, 2, 3));
        when(session.getCompletedCheckpointsFor("pilot-2")).thenReturn(List.of(1));

        when(repository.existsById(gameId)).thenReturn(false);

        service.recordMatch(room, session);

        ArgumentCaptor<MatchRecordEntity> captor = ArgumentCaptor.forClass(MatchRecordEntity.class);
        verify(repository, times(1)).save(captor.capture());
        verify(repository, times(1)).flush();

        MatchRecordEntity saved = captor.getValue();
        assertEquals(gameId, saved.getId());
        assertEquals("Risky Crossing", saved.getMapName());
        assertEquals(4, saved.getRounds());
        assertEquals(3, saved.getTotalCheckpoints());
        assertEquals("COMPLETED", saved.getStatus());
        assertEquals("pilot-1", saved.getWinnerPlayerId());
        assertEquals("Ada", saved.getWinnerPlayerName());

        assertEquals(2, saved.getPlayers().size());
        MatchPlayerEntity rank1 = saved.getPlayers().get(0);
        assertEquals("pilot-1", rank1.getPlayerId());
        assertEquals(1, rank1.getFinalRank());
        assertTrue(rank1.isWinner());
        assertEquals(3, rank1.getCompletedCheckpoints());

        MatchPlayerEntity rank2 = saved.getPlayers().get(1);
        assertEquals("pilot-2", rank2.getPlayerId());
        assertEquals(2, rank2.getFinalRank());
        assertFalse(rank2.isWinner());
        assertEquals(1, rank2.getCompletedCheckpoints());
    }

    @Test
    void isIdempotentAndDoesNotDuplicateMatch() {
        UUID gameId = UUID.randomUUID();
        GameRoom room = new GameRoom(gameId, "ABCDEF", "p1", List.of(), RoomStatus.STARTED);
        GameSession session = mock(GameSession.class);

        when(repository.existsById(gameId)).thenReturn(true);

        service.recordMatch(room, session);

        verify(repository, never()).save(any());
    }

    @Test
    void returnsPlayerMatchHistoryFormatted() {
        String playerId = "pilot-1";
        UUID matchId = UUID.randomUUID();

        MatchRecordEntity match = new MatchRecordEntity();
        match.setId(matchId);
        match.setRoomCode("TEST01");
        match.setMapName("Burnout");
        match.setTraining(false);
        match.setRounds(5);
        match.setTotalCheckpoints(2);
        match.setStatus("COMPLETED");
        match.setPlayedAt(Instant.now());
        match.setWinnerPlayerId(playerId);
        match.setWinnerPlayerName("Ada");

        MatchPlayerEntity p = new MatchPlayerEntity();
        p.setPlayerId(playerId);
        p.setPlayerName("Ada");
        p.setFinalRank(1);
        p.setCompletedCheckpoints(2);
        p.setWinner(true);
        match.addPlayer(p);

        when(repository.findMatchesByPlayerIdWithPlayers(playerId)).thenReturn(List.of(match));

        var result = service.getPlayerMatchHistory(playerId);

        assertEquals(1, result.size());
        var history = result.get(0);
        assertEquals(matchId, history.matchId());
        assertEquals("Burnout", history.mapName());
        assertNotNull(history.myResult());
        assertEquals(1, history.myResult().rank());
        assertTrue(history.myResult().won());
    }
}
