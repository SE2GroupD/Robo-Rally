package com.groupd.roborally.game.dto.request;

import com.groupd.roborally.game.model.CardType;
import java.util.List;

/** The authenticated player's private register selections, including empty slots. */
public record ProgramDraftRequest(List<CardType> registers, Integer expectedRound) {}
