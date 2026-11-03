package com.groupd.roborally.game.application;

import com.groupd.roborally.game.domain.Direction;
import com.groupd.roborally.game.domain.PriorityAntenna;

public record AntennaResultDto(int x, int y, Direction facing) {

    public static AntennaResultDto mapToAntennaResultDto(PriorityAntenna antenna) {
        return new AntennaResultDto(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
