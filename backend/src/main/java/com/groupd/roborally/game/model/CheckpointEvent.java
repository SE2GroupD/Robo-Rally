package com.groupd.roborally.game.model;

/** A checkpoint claimed while a register's board effects resolve. */
public record CheckpointEvent(String playerId, int checkpointNumber) {
}
