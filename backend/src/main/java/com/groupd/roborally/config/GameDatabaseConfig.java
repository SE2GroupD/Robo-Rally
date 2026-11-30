package com.groupd.roborally.config;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.jdbc.DataSourceBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.boot.jpa.EntityManagerFactoryBuilder;
import org.springframework.transaction.PlatformTransactionManager;

import javax.sql.DataSource;
import java.util.Map;

@Configuration
@EnableJpaRepositories(
    basePackages = {"com.groupd.roborally.game.repository", "com.groupd.roborally.maps.repository", "com.groupd.roborally.profile.repository"},
    entityManagerFactoryRef = "gameEntityManagerFactory",
    transactionManagerRef = "gameTransactionManager"
)
public class GameDatabaseConfig {

    @Bean(name = "gameDataSource")
    @ConfigurationProperties(prefix = "spring.datasource.game")
    public DataSource createGameDataSource() {
        return DataSourceBuilder.create().build();
    }

    @Bean(name = "gameEntityManagerFactory")
    public LocalContainerEntityManagerFactoryBean createGameEntityManagerFactory(
            EntityManagerFactoryBuilder builder, 
            @Qualifier("gameDataSource") DataSource dataSource) {
        return builder
                .dataSource(dataSource)
                .packages("com.groupd.roborally.game.entity", "com.groupd.roborally.maps.entity", "com.groupd.roborally.profile.entity")
                .persistenceUnit("game")
                .properties(Map.of("hibernate.hbm2ddl.auto", "none"))
                .build();
    }

    @Bean(name = "gameTransactionManager")
    public PlatformTransactionManager createGameTransactionManager(
            @Qualifier("gameEntityManagerFactory") LocalContainerEntityManagerFactoryBean gameEntityManagerFactory) {
        return new JpaTransactionManager(gameEntityManagerFactory.getObject());
    }
}
