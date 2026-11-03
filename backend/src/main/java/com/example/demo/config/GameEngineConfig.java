package com.example.demo.config;
import com.example.demo.game.domain.GameEngine;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class GameEngineConfig {
    @Bean
    GameEngine gameEngine() { return new GameEngine(); }
}
