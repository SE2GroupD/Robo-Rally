package com.groupd.roborally.profile.service;

import com.groupd.roborally.profile.dto.request.UpdateProfileRequest;
import com.groupd.roborally.profile.dto.response.ProfileResponse;
import com.groupd.roborally.profile.entity.PlayerProfileEntity;
import com.groupd.roborally.profile.exception.InvalidProfileException;
import com.groupd.roborally.profile.repository.PlayerProfileRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
public class DefaultProfileService implements ProfileService {

    public static final int ROBOT_COUNT = 6;
    public static final int AVATAR_COUNT = 8;
    public static final int MAX_BIO_LENGTH = 200;

    private final PlayerProfileRepository profiles;

    public DefaultProfileService(PlayerProfileRepository profiles) {
        this.profiles = profiles;
    }

    @Override
    @Transactional(value = "gameTransactionManager", readOnly = true)
    public ProfileResponse getProfile(String playerId) {
        return profiles.findById(playerId)
                .map(profile -> new ProfileResponse(profile.getFavouriteRobot(), profile.getAvatarId(), profile.getBio()))
                .orElseGet(() -> new ProfileResponse(null, null, null));
    }

    @Override
    @Transactional("gameTransactionManager")
    public ProfileResponse updateProfile(String playerId, UpdateProfileRequest request) {
        if (request == null) {
            throw new InvalidProfileException("Profile details are required.");
        }
        checkChoice(request.favouriteRobot(), ROBOT_COUNT, "Choose one of the " + ROBOT_COUNT + " robots.");
        checkChoice(request.avatarId(), AVATAR_COUNT, "Choose one of the preset avatars.");
        String bio = cleanBio(request.bio());

        profiles.save(new PlayerProfileEntity(playerId, request.favouriteRobot(), request.avatarId(), bio, Instant.now()));
        return new ProfileResponse(request.favouriteRobot(), request.avatarId(), bio);
    }

    private static void checkChoice(Integer choice, int count, String message) {
        if (choice != null && (choice < 1 || choice > count)) {
            throw new InvalidProfileException(message);
        }
    }

    /** A bio made only of spaces counts as empty. */
    private static String cleanBio(String bio) {
        if (bio == null || bio.isBlank()) return null;
        String trimmed = bio.strip();
        if (trimmed.length() > MAX_BIO_LENGTH) {
            throw new InvalidProfileException("The bio can have at most " + MAX_BIO_LENGTH
                    + " characters. Yours has " + trimmed.length() + ".");
        }
        return trimmed;
    }
}
