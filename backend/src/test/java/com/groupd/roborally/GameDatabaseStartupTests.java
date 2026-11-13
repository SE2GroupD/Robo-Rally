package com.groupd.roborally;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import jakarta.persistence.EntityManagerFactory;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
@ActiveProfiles("test")
class GameDatabaseStartupTests {

    @Autowired
    @Qualifier("gameEntityManagerFactory")
    private EntityManagerFactory gameEntityManagerFactory;

    @Test
    void gamePersistenceUnitDoesNotCreateTablesAtStartup() {
        assertEquals("none", gameEntityManagerFactory.getProperties().get("hibernate.hbm2ddl.auto"));
    }
}
