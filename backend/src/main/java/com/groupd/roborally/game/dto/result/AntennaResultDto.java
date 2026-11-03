package com.groupd.roborally.game.dto.result;

import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.PriorityAntenna;

public record AntennaResultDto(int x, int y, Direction facing) {

    public static AntennaResultDto mapToAntennaResultDto(PriorityAntenna antenna) {
        return new AntennaResultDto(antenna.position().x(), antenna.position().y(), antenna.facing());
    }
}
