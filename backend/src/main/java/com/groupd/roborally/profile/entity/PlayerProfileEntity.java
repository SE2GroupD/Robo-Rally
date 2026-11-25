package com.groupd.roborally.profile.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "player_profiles")
public class PlayerProfileEntity {

    @Id
    @Column(name = "player_id", nullable = false, updatable = false, length = 128)
    private String playerId;

    @Column(name = "favourite_robot")
    private Integer favouriteRobot;

    @Column(name = "avatar_id")
    private Integer avatarId;

    @Column(name = "bio", length = 200)
    private String bio;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public PlayerProfileEntity() {}

    public PlayerProfileEntity(String playerId, Integer favouriteRobot, Integer avatarId, String bio, Instant updatedAt) {
        this.playerId = playerId;
        this.favouriteRobot = favouriteRobot;
        this.avatarId = avatarId;
        this.bio = bio;
        this.updatedAt = updatedAt;
    }

    public String getPlayerId() { return playerId; }
    public void setPlayerId(String playerId) { this.playerId = playerId; }

    public Integer getFavouriteRobot() { return favouriteRobot; }
    public void setFavouriteRobot(Integer favouriteRobot) { this.favouriteRobot = favouriteRobot; }

    public Integer getAvatarId() { return avatarId; }
    public void setAvatarId(Integer avatarId) { this.avatarId = avatarId; }

    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
