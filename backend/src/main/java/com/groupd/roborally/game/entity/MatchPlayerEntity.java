package com.groupd.roborally.game.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "match_players", indexes = {
    @Index(name = "idx_match_players_player_id", columnList = "player_id"),
    @Index(name = "idx_match_players_match_id", columnList = "match_id")
})
public class MatchPlayerEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "match_id", nullable = false)
    private MatchRecordEntity match;

    @Column(name = "player_id", nullable = false, length = 128)
    private String playerId;

    @Column(name = "player_name", nullable = false, length = 128)
    private String playerName;

    @Column(name = "avatar_id")
    private Integer avatarId;

    @Column(name = "robot_name", length = 64)
    private String robotName;

    @Column(name = "final_rank", nullable = false)
    private int finalRank;

    @Column(name = "completed_checkpoints", nullable = false)
    private int completedCheckpoints;

    @Column(name = "winner", nullable = false)
    private boolean winner;

    public MatchPlayerEntity() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public MatchRecordEntity getMatch() { return match; }
    public void setMatch(MatchRecordEntity match) { this.match = match; }

    public String getPlayerId() { return playerId; }
    public void setPlayerId(String playerId) { this.playerId = playerId; }

    public String getPlayerName() { return playerName; }
    public void setPlayerName(String playerName) { this.playerName = playerName; }

    public Integer getAvatarId() { return avatarId; }
    public void setAvatarId(Integer avatarId) { this.avatarId = avatarId; }

    public String getRobotName() { return robotName; }
    public void setRobotName(String robotName) { this.robotName = robotName; }

    public int getFinalRank() { return finalRank; }
    public void setFinalRank(int finalRank) { this.finalRank = finalRank; }

    public int getCompletedCheckpoints() { return completedCheckpoints; }
    public void setCompletedCheckpoints(int completedCheckpoints) { this.completedCheckpoints = completedCheckpoints; }

    public boolean isWinner() { return winner; }
    public void setWinner(boolean winner) { this.winner = winner; }
}
