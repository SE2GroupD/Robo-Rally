package com.example.demo.game.application;

import com.example.demo.game.domain.Direction;
import com.example.demo.game.domain.PriorityAntenna;

public record AntennaView(int x, int y, Direction facing) {

    public static AntennaView from(PriorityAntenna antenna) {
        return new AntennaView(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
