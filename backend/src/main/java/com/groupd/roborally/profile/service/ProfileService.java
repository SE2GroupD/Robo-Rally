package com.groupd.roborally.profile.service;

import com.groupd.roborally.profile.dto.request.UpdateProfileRequest;
import com.groupd.roborally.profile.dto.response.ProfileResponse;

public interface ProfileService {
    /** The profile of a player, empty if they never saved one. */
    ProfileResponse getProfile(String playerId);

    /** Replaces the whole profile. Fields left out are cleared. */
    ProfileResponse updateProfile(String playerId, UpdateProfileRequest request);
}
