package com.groupd.roborally.game.model;

/** A programming card that turns into another card once its player has chosen which. */
public sealed interface SpecialProgrammingCard extends Card permits WeaselRoutine, SandboxRoutine {
}
