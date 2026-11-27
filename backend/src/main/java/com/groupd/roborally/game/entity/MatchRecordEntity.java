package com.groupd.roborally.game.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "matches", indexes = {
    @Index(name = "idx_matches_played_at", columnList = "played_at DESC")
})
public class MatchRecordEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "room_code", length = 16)
    private String roomCode;

    @Column(name = "map_id", length = 64)
    private String mapId;

    @Column(name = "map_name", length = 128)
    private String mapName;

    @Column(name = "training", nullable = false)
    private boolean training;

    @Column(name = "rounds", nullable = false)
    private int rounds;

    @Column(name = "total_checkpoints", nullable = false)
    private int totalCheckpoints;

    @Column(name = "status", nullable = false, length = 32)
    private String status; // "COMPLETED" or "STOPPED"

    @Column(name = "winner_player_id", length = 128)
    private String winnerPlayerId;

    @Column(name = "winner_player_name", length = 128)
    private String winnerPlayerName;

    @Column(name = "played_at", nullable = false)
    private Instant playedAt;

    @Column(name = "replay_json", columnDefinition = "TEXT")
    private String replayJson;

    @OneToMany(mappedBy = "match", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("finalRank ASC")
    private List<MatchPlayerEntity> players = new ArrayList<>();

    public MatchRecordEntity() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getRoomCode() { return roomCode; }
    public void setRoomCode(String roomCode) { this.roomCode = roomCode; }

    public String getMapId() { return mapId; }
    public void setMapId(String mapId) { this.mapId = mapId; }

    public String getMapName() { return mapName; }
    public void setMapName(String mapName) { this.mapName = mapName; }

    public boolean isTraining() { return training; }
    public void setTraining(boolean training) { this.training = training; }

    public int getRounds() { return rounds; }
    public void setRounds(int rounds) { this.rounds = rounds; }

    public int getTotalCheckpoints() { return totalCheckpoints; }
    public void setTotalCheckpoints(int totalCheckpoints) { this.totalCheckpoints = totalCheckpoints; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getWinnerPlayerId() { return winnerPlayerId; }
    public void setWinnerPlayerId(String winnerPlayerId) { this.winnerPlayerId = winnerPlayerId; }

    public String getWinnerPlayerName() { return winnerPlayerName; }
    public void setWinnerPlayerName(String winnerPlayerName) { this.winnerPlayerName = winnerPlayerName; }

    public Instant getPlayedAt() { return playedAt; }
    public void setPlayedAt(Instant playedAt) { this.playedAt = playedAt; }

    public String getReplayJson() { return replayJson; }
    public void setReplayJson(String replayJson) { this.replayJson = replayJson; }

    public List<MatchPlayerEntity> getPlayers() { return players; }
    public void setPlayers(List<MatchPlayerEntity> players) { this.players = players; }

    public void addPlayer(MatchPlayerEntity player) {
        players.add(player);
        player.setMatch(this);
    }
}
