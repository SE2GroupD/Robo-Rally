package com.groupd.roborally.account.repository;

public interface AuthUserRepository {
    /** Deletes the player's login. Returns how many users were removed: 1, or 0 if already gone. */
    int deleteUser(String userId);
}