package com.example.demo.model;

/** A robot name that belongs to a player, either saved or offered to them as a suggestion. */
public record ReservedRobotName(String playerId, String robotName) {
}
