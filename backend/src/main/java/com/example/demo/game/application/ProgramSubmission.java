package com.example.demo.game.application;

import com.example.demo.game.domain.CardType;
import java.util.List;

public record ProgramSubmission(List<CardType> registers) {
}
