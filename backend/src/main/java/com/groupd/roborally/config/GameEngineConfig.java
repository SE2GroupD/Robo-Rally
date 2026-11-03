package com.groupd.roborally.config;
import com.groupd.roborally.game.service.engine.GameEngine;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class GameEngineConfig {
    @Bean("gameEngine")
    GameEngine createGameEngine() { return new GameEngine(); }
}
