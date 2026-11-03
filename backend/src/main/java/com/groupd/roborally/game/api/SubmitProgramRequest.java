package com.groupd.roborally.game.api;

import com.groupd.roborally.game.domain.CardType;
import java.util.List;

public record SubmitProgramRequest(List<CardType> registers) {
}
