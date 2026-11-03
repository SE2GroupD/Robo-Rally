package com.groupd.roborally.game.application;

import com.groupd.roborally.game.domain.CardType;
import java.util.List;

public record ProgramSubmission(List<CardType> registers) {
}
