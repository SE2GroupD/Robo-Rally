package com.groupd.roborally.profile.dto.request;

/** What a player wants their profile to contain. A missing field clears it. */
public record UpdateProfileRequest(Integer favouriteRobot, Integer avatarId, String bio) {
}
