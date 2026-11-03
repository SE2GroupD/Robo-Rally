package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.Direction;
import com.groupd.roborally.game.domain.PriorityAntenna;

public record AntennaDto(int x, int y, Direction facing) {

    public static AntennaDto mapToAntennaDto(PriorityAntenna antenna) {
        return new AntennaDto(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
