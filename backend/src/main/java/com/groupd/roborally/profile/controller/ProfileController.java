package com.groupd.roborally.profile.controller;

import com.groupd.roborally.profile.dto.request.UpdateProfileRequest;
import com.groupd.roborally.profile.dto.response.ProfileResponse;
import com.groupd.roborally.profile.exception.InvalidProfileException;
import com.groupd.roborally.profile.service.ProfileService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    /** The profile of the signed-in player. */
    @GetMapping
    public ProfileResponse getMyProfile(@AuthenticationPrincipal Jwt jwt) {
        return profileService.getProfile(jwt.getSubject());
    }

    /** Saves the signed-in player's profile. Only a player can change their own. */
    @PutMapping
    public ProfileResponse updateMyProfile(@RequestBody UpdateProfileRequest request, @AuthenticationPrincipal Jwt jwt) {
        return profileService.updateProfile(jwt.getSubject(), request);
    }

    /** Any signed-in player can look at another player's profile, for example from the lobby. */
    @GetMapping("/{playerId}")
    public ProfileResponse getPlayerProfile(@PathVariable String playerId) {
        return profileService.getProfile(playerId);
    }

    @ExceptionHandler(InvalidProfileException.class)
    public ResponseEntity<Map<String, String>> handleInvalidProfile(InvalidProfileException exception) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "error", "INVALID_PROFILE",
                "message", exception.getMessage()));
    }
}
