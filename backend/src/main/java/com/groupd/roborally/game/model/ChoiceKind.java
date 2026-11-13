package com.groupd.roborally.game.model;

/** What a player the round is waiting on has to decide. */
public enum ChoiceKind {
    /** Which action a Weasel or Sandbox Routine becomes. */
    CARD,
    /** Which way a rebooted robot faces. */
    REBOOT_DIRECTION
}
