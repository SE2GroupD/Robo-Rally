package com.example.demo.game.api;

import com.example.demo.game.domain.CardType;
import java.util.List;

public record ProgramRegisterDto(List<CardType> registers) {
}
