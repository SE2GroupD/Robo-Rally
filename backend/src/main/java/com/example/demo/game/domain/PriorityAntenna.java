package com.example.demo.game.domain;

public record PriorityAntenna(Position position, Direction facing) {

    public PriorityAntenna {
        if (position == null || facing == null) {
            throw new IllegalArgumentException("Antenna needs a position and a facing direction");
        }
    }

    
}
