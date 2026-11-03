package com.example.demo.dto;

import com.example.demo.model.Direction;
import com.example.demo.model.PriorityAntenna;

public record AntennaDto(int x, int y, Direction facing) {

    public static AntennaDto from(PriorityAntenna antenna) {
        return new AntennaDto(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
