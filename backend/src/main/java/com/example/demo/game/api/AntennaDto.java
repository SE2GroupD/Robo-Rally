package com.example.demo.game.api;

import com.example.demo.game.domain.Direction;
import com.example.demo.game.domain.PriorityAntenna;

public record AntennaDto(int x, int y, Direction facing) {

    public static AntennaDto from(PriorityAntenna antenna) {
        return new AntennaDto(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
