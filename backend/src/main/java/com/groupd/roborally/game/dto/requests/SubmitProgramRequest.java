package com.groupd.roborally.game.dto.requests;

import com.groupd.roborally.game.model.CardType;
import java.util.List;

public record SubmitProgramRequest(List<CardType> registers) {
}
