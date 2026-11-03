package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.PriorityAntenna;

public record AntennaResponse(int x, int y, Direction facing) {

    public static AntennaResponse mapToAntennaResponse(PriorityAntenna antenna) {
        return new AntennaResponse(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
