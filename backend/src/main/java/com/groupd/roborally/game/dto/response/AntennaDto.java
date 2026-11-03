package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.PriorityAntenna;

public record AntennaDto(int x, int y, Direction facing) {

    public static AntennaDto mapToAntennaDto(PriorityAntenna antenna) {
        return new AntennaDto(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
