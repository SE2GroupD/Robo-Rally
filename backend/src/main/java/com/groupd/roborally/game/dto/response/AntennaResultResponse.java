package com.groupd.roborally.game.dto.response;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.PriorityAntenna;

public record AntennaResultResponse(int x, int y, Direction facing) {

    public static AntennaResultResponse mapToAntennaResultResponse(PriorityAntenna antenna) {
        return new AntennaResultResponse(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
