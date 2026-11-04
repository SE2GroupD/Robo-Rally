package com.groupd.roborally.config;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class BoardJsonConfig {
    @Bean("boardJsonCustomizer")
    JsonMapperBuilderCustomizer createBoardJsonCustomizer() {
        return builder -> BoardJsonMapperConfigurer.configure(builder, false);
    }
}
