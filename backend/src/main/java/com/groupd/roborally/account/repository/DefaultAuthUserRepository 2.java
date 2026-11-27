package com.groupd.roborally.account.repository;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import javax.sql.DataSource;

/**
 * US48. Neon's managed auth has no self-service delete, so the login is removed directly
 * from Neon's auth tables. Sessions, passwords and memberships cascade with the user.
 */
@Repository
public class DefaultAuthUserRepository implements AuthUserRepository {
    private final JdbcTemplate jdbc;

    public DefaultAuthUserRepository(@Qualifier("authDataSource") DataSource dataSource) {
        this.jdbc = new JdbcTemplate(dataSource);
    }

    @Override
    public int deleteUser(String userId) {
        return jdbc.update("DELETE FROM neon_auth.\"user\" WHERE CAST(id AS VARCHAR) = ?", userId);
    }
}