package com.groupd.roborally.account.service;

import com.groupd.roborally.account.repository.AuthUserRepository;
import com.groupd.roborally.game.repository.MatchRecordRepository;
import com.groupd.roborally.profile.repository.PlayerProfileRepository;
import com.groupd.roborally.room.repository.FinishedPublicRoomRepository;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static com.groupd.roborally.account.service.DefaultAccountService.DELETED_PLAYER_ID;
import static com.groupd.roborally.account.service.DefaultAccountService.DELETED_PLAYER_NAME;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DefaultAccountServiceTests {
    private final MatchRecordRepository matches = mock(MatchRecordRepository.class);
    private final FinishedPublicRoomRepository finishedRooms = mock(FinishedPublicRoomRepository.class);
    private final PlayerProfileRepository profiles = mock(PlayerProfileRepository.class);
    private final AuthUserRepository authUsers = mock(AuthUserRepository.class);
    private final DefaultAccountService service = new DefaultAccountService(matches, finishedRooms, profiles, authUsers);

    @Test
    void anonymisesTheirRecordsAndRemovesTheirProfileAndLogin() {
        service.deleteAccountData("p1");

        verify(finishedRooms).anonymiseHost("p1", DELETED_PLAYER_NAME);
        verify(matches).anonymiseWinner("p1", DELETED_PLAYER_ID, DELETED_PLAYER_NAME);
        verify(matches).anonymisePlayer("p1", DELETED_PLAYER_ID, DELETED_PLAYER_NAME);
        verify(profiles).deleteById("p1");
        verify(authUsers).deleteUser("p1");
    }

    @Test
    void publicRoomsGoFirstAndTheLoginGoesLast() {
        service.deleteAccountData("p1");

        // Rooms need the real name still in match history; the login goes last so a failure there undoes the rest.
        InOrder order = inOrder(finishedRooms, matches, profiles, authUsers);
        order.verify(finishedRooms).anonymiseHost(any(), any());
        order.verify(matches).anonymiseWinner(any(), any(), any());
        order.verify(matches).anonymisePlayer(any(), any(), any());
        order.verify(profiles).deleteById(any());
        order.verify(authUsers).deleteUser(any());
    }

    @Test
    void aFailedLoginDeletionIsReportedToTheCaller() {
        doThrow(new IllegalStateException("Neon unavailable")).when(authUsers).deleteUser("p1");

        assertThrows(IllegalStateException.class, () -> service.deleteAccountData("p1"));
    }

    @Test
    void everythingHappensInOneGameDatabaseTransaction() throws NoSuchMethodException {
        Transactional transactional = DefaultAccountService.class
                .getMethod("deleteAccountData", String.class).getAnnotation(Transactional.class);

        assertNotNull(transactional);
        assertEquals("gameTransactionManager", transactional.value());
    }

    @Test
    void theSharedDeletedIdCanNeverBeARealAccount() {
        // Neon user IDs are UUIDs, so an ID that is not a UUID can never match a real player.
        assertThrows(IllegalArgumentException.class, () -> UUID.fromString(DELETED_PLAYER_ID));
    }
}