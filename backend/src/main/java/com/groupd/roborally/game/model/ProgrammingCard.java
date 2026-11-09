package com.groupd.roborally.game.model;

/** A card from the starting deck that is played from a register. */
public sealed interface ProgrammingCard extends Card permits Move, BackUp, Turn, Again, PowerUp {
}
