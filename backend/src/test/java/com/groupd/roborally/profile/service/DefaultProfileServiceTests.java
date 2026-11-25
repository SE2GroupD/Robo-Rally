package com.groupd.roborally.profile.service;

import com.groupd.roborally.profile.dto.request.UpdateProfileRequest;
import com.groupd.roborally.profile.dto.response.ProfileResponse;
import com.groupd.roborally.profile.entity.PlayerProfileEntity;
import com.groupd.roborally.profile.exception.InvalidProfileException;
import com.groupd.roborally.profile.repository.PlayerProfileRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DefaultProfileServiceTests {
    private final PlayerProfileRepository repository = mock(PlayerProfileRepository.class);
    private final DefaultProfileService service = new DefaultProfileService(repository);

    @Test
    void aPlayerWhoNeverSavedAProfileHasAnEmptyOne() {
        when(repository.findById("p1")).thenReturn(Optional.empty());

        assertEquals(new ProfileResponse(null, null, null), service.getProfile("p1"));
    }

    @Test
    void returnsTheSavedProfile() {
        when(repository.findById("p1")).thenReturn(Optional.of(new PlayerProfileEntity("p1", 3, 5, "Hello", Instant.now())));

        assertEquals(new ProfileResponse(3, 5, "Hello"), service.getProfile("p1"));
    }

    @Test
    void savesAValidProfileForThatPlayer() {
        var response = service.updateProfile("p1", new UpdateProfileRequest(6, 8, "  Fast and furious  "));

        assertEquals(new ProfileResponse(6, 8, "Fast and furious"), response);
        var saved = ArgumentCaptor.forClass(PlayerProfileEntity.class);
        verify(repository).save(saved.capture());
        assertEquals("p1", saved.getValue().getPlayerId());
        assertEquals(6, saved.getValue().getFavouriteRobot());
        assertEquals(8, saved.getValue().getAvatarId());
        assertEquals("Fast and furious", saved.getValue().getBio());
    }

    @Test
    void leavingFieldsOutClearsThem() {
        var response = service.updateProfile("p1", new UpdateProfileRequest(null, null, "   "));

        assertEquals(new ProfileResponse(null, null, null), response);
    }

    @Test
    void aBioOfExactlyTwoHundredCharactersIsAccepted() {
        String bio = "a".repeat(200);

        assertEquals(bio, service.updateProfile("p1", new UpdateProfileRequest(null, null, bio)).bio());
    }

    @Test
    void aLongerBioIsRejectedWithTheReason() {
        var exception = assertThrows(InvalidProfileException.class,
                () -> service.updateProfile("p1", new UpdateProfileRequest(null, null, "a".repeat(201))));

        assertTrue(exception.getMessage().contains("at most 200 characters"));
        verify(repository, never()).save(any());
    }

    @Test
    void onlyTheSixGameRobotsCanBeTheFavourite() {
        assertThrows(InvalidProfileException.class, () -> service.updateProfile("p1", new UpdateProfileRequest(0, null, null)));
        assertThrows(InvalidProfileException.class, () -> service.updateProfile("p1", new UpdateProfileRequest(7, null, null)));
        assertDoesNotThrow(() -> service.updateProfile("p1", new UpdateProfileRequest(1, null, null)));
        assertDoesNotThrow(() -> service.updateProfile("p1", new UpdateProfileRequest(6, null, null)));
    }

    @Test
    void onlyPresetAvatarsCanBeChosen() {
        assertThrows(InvalidProfileException.class, () -> service.updateProfile("p1", new UpdateProfileRequest(null, 0, null)));
        assertThrows(InvalidProfileException.class, () -> service.updateProfile("p1", new UpdateProfileRequest(null, 9, null)));
        assertDoesNotThrow(() -> service.updateProfile("p1", new UpdateProfileRequest(null, 8, null)));
    }

    @Test
    void aMissingRequestIsRejected() {
        assertThrows(InvalidProfileException.class, () -> service.updateProfile("p1", null));
    }
}
