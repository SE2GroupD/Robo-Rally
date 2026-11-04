package com.groupd.roborally.game.dto.request;

import com.groupd.roborally.game.model.CardType;
import java.util.List;

public record SubmitProgramRequest(List<CardType> registers, Integer expectedRound) {
    public SubmitProgramRequest(List<CardType> registers) { this(registers, null); }

}
