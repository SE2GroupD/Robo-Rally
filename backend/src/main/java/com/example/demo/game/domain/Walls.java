package com.example.demo.game.domain;

public record Walls(
        boolean north,
        boolean east,
        boolean south,
        boolean west
) {
}
