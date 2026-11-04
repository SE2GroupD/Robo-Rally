package com.groupd.roborally.game.service;

import com.groupd.roborally.game.model.CardType;
import java.util.List;

public record ProgramSubmission(List<CardType> registers, Integer expectedRound) {
    public ProgramSubmission(List<CardType> registers) { this(registers, null); }
}
