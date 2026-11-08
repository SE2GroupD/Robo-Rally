package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.MatchHistoryResponse;
import com.groupd.roborally.game.dto.response.MatchPlayerResponse;
import com.groupd.roborally.game.entity.MatchPlayerEntity;
import com.groupd.roborally.game.entity.MatchRecordEntity;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.repository.MatchRecordRepository;
import com.groupd.roborally.room.model.GameRoom;
import com.groupd.roborally.room.model.RoomPlayer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class DefaultMatchHistoryService implements MatchHistoryService {

    private static final Logger LOGGER = LoggerFactory.getLogger(DefaultMatchHistoryService.class);

    private final MatchRecordRepository matchRecordRepository;

    public DefaultMatchHistoryService(MatchRecordRepository matchRecordRepository) {
        this.matchRecordRepository = matchRecordRepository;
    }

    @Override
    @Transactional("gameTransactionManager")
    public void recordMatch(GameRoom room, GameSession session) {
        if (room == null || session == null) {
            throw new IllegalArgumentException("Match room and session are required for history recording");
        }

        UUID matchId = room.gameId();
        LOGGER.info("Preparing match history: gameId={}, players={}, winnerPlayerId={}",
                matchId, room.players().size(), session.getWinnerPlayerId());
        if (matchRecordRepository.existsById(matchId)) {
            LOGGER.info("Match history already exists: gameId={}", matchId);
            return; // Idempotent safeguard
        }

        MatchRecordEntity match = new MatchRecordEntity();
        match.setId(matchId);
        match.setRoomCode(room.roomCode());
        match.setMapId(room.mapId());

        String mapName = room.mapId();
        if (session.getGameMap() != null && session.getGameMap().getLayout() != null) {
            mapName = session.getGameMap().getLayout().name();
        }
        match.setMapName(mapName != null ? mapName : "Robo Rally Course");
        match.setTraining(room.training());
        match.setRounds(session.getRound());
        match.setTotalCheckpoints(session.getGameMap() != null ? session.getGameMap().getFinalCheckpointNumber() : 0);
        match.setStatus(session.hasWinner() ? "COMPLETED" : "STOPPED");
        match.setPlayedAt(Instant.now());

        String winnerId = session.getWinnerPlayerId();
        match.setWinnerPlayerId(winnerId);

        String winnerName = null;
        if (winnerId != null) {
            winnerName = room.players().stream()
                    .filter(p -> p.playerId().equals(winnerId))
                    .map(RoomPlayer::playerName)
                    .findFirst()
                    .orElse("Unknown Winner");
        }
        match.setWinnerPlayerName(winnerName);

        // Build player progress and calculate ranks
        List<PlayerRankEntry> rankedPlayers = new ArrayList<>();
        for (RoomPlayer player : room.players()) {
            int completedCheckpoints = 0;
            try {
                completedCheckpoints = session.getCompletedCheckpointsFor(player.playerId()).size();
            } catch (IllegalStateException exception) {
                LOGGER.warn("Checkpoint progress unavailable for removed player: gameId={}, playerId={}; recording zero checkpoints",
                        matchId, player.playerId(), exception);
            }
            boolean isWinner = player.playerId().equals(winnerId);
            rankedPlayers.add(new PlayerRankEntry(player, completedCheckpoints, isWinner));
        }

        // Sort: Winner first, then by completedCheckpoints DESC
        rankedPlayers.sort((a, b) -> {
            if (a.isWinner) return -1;
            if (b.isWinner) return 1;
            return Integer.compare(b.completedCheckpoints, a.completedCheckpoints);
        });

        int currentRank = 1;
        for (int i = 0; i < rankedPlayers.size(); i++) {
            PlayerRankEntry entry = rankedPlayers.get(i);
            if (i > 0) {
                PlayerRankEntry prev = rankedPlayers.get(i - 1);
                if (prev.isWinner || entry.completedCheckpoints != prev.completedCheckpoints) {
                    currentRank = i + 1;
                }
            }

            MatchPlayerEntity playerEntity = new MatchPlayerEntity();
            playerEntity.setPlayerId(entry.player.playerId());
            playerEntity.setPlayerName(entry.player.playerName());
            playerEntity.setAvatarId(entry.player.avatarId());
            playerEntity.setRobotName(entry.player.robotName());
            playerEntity.setCompletedCheckpoints(entry.completedCheckpoints);
            playerEntity.setFinalRank(currentRank);
            playerEntity.setWinner(entry.isWinner);
            match.addPlayer(playerEntity);
        }

        LOGGER.info("Saving match history: gameId={}, players={}, winnerPlayerId={}",
                matchId, match.getPlayers().size(), winnerId);
        matchRecordRepository.save(match);
        matchRecordRepository.flush();
        LOGGER.info("Match history SQL flush succeeded: gameId={}, players={}; awaiting transaction commit",
                matchId, match.getPlayers().size());
    }

    @Override
    @Transactional(value = "gameTransactionManager", readOnly = true)
    public List<MatchHistoryResponse> getPlayerMatchHistory(String playerId) {
        LOGGER.info("Loading match history: playerId={}", playerId);
        List<MatchRecordEntity> matches = matchRecordRepository.findMatchesByPlayerIdWithPlayers(playerId);
        LOGGER.info("Match history query completed: playerId={}, matches={}", playerId, matches.size());
        List<MatchHistoryResponse> responses = new ArrayList<>();

        for (MatchRecordEntity match : matches) {
            MatchPlayerResponse myResult = null;
            List<MatchPlayerResponse> standings = new ArrayList<>();

            for (MatchPlayerEntity p : match.getPlayers()) {
                MatchPlayerResponse playerResp = new MatchPlayerResponse(
                        p.getPlayerId(),
                        p.getPlayerName(),
                        p.getAvatarId(),
                        p.getRobotName(),
                        p.getFinalRank(),
                        p.getCompletedCheckpoints(),
                        p.isWinner()
                );
                standings.add(playerResp);
                if (p.getPlayerId().equals(playerId)) {
                    myResult = playerResp;
                }
            }

            responses.add(new MatchHistoryResponse(
                    match.getId(),
                    match.getRoomCode(),
                    match.getMapId(),
                    match.getMapName(),
                    match.isTraining(),
                    match.getPlayedAt(),
                    match.getRounds(),
                    match.getTotalCheckpoints(),
                    match.getStatus(),
                    match.getWinnerPlayerId(),
                    match.getWinnerPlayerName(),
                    myResult,
                    standings
            ));
        }

        return responses;
    }

    private record PlayerRankEntry(RoomPlayer player, int completedCheckpoints, boolean isWinner) {}
}
