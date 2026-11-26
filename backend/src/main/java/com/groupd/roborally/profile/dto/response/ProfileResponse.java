package com.groupd.roborally.profile.dto.response;

/** A player's profile. Every field is optional and empty until the player fills it in. */
public record ProfileResponse(Integer favouriteRobot, Integer avatarId, String bio) {
}
