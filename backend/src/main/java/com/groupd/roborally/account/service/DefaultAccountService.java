package com.groupd.roborally.account.service;

import com.groupd.roborally.account.repository.AuthUserRepository;
import com.groupd.roborally.game.repository.MatchRecordRepository;
import com.groupd.roborally.profile.repository.PlayerProfileRepository;
import com.groupd.roborally.room.repository.FinishedPublicRoomRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DefaultAccountService implements AccountService {

    /** Every deleted player shares this ID. Neon user IDs are UUIDs, so it never matches a real account. */
    public static final String DELETED_PLAYER_ID = "deleted-user";
    public static final String DELETED_PLAYER_NAME = "Deleted user";

    private final MatchRecordRepository matches;
    private final FinishedPublicRoomRepository finishedRooms;
    private final PlayerProfileRepository profiles;
    private final AuthUserRepository authUsers;
    public DefaultAccountService(MatchRecordRepository matches,
                                 FinishedPublicRoomRepository finishedRooms,
                                 PlayerProfileRepository profiles,
                                 AuthUserRepository authUsers) {
        this.matches = matches;
        this.finishedRooms = finishedRooms;
        this.profiles = profiles;
        this.authUsers = authUsers;
    }

    @Override
    @Transactional("gameTransactionManager")
    public void deleteAccountData(String playerId) {
        // anonymiseHost must run first: it finds the host through the player's real name in match_players.
        finishedRooms.anonymiseHost(playerId, DELETED_PLAYER_NAME);
        matches.anonymiseWinner(playerId, DELETED_PLAYER_ID, DELETED_PLAYER_NAME);
        matches.anonymisePlayer(playerId, DELETED_PLAYER_ID, DELETED_PLAYER_NAME);
        profiles.deleteById(playerId);

        // Last: if deleting the login fails, the game-data changes above are rolled back.
        authUsers.deleteUser(playerId);
    }
}
