package com.groupd.roborally.game.domain;

public record Walls(
        boolean north,
        boolean east,
        boolean south,
        boolean west
) {
}
