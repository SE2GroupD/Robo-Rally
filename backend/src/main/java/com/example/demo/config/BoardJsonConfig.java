package com.example.demo.config;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class BoardJsonConfig {
    @Bean
    JsonMapperBuilderCustomizer boardJsonCustomizer() {
        return builder -> BoardJson.configure(builder, false);
    }
}
