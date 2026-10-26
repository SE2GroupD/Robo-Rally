package com.example.demo.service;

import com.example.demo.model.CardType;
import com.example.demo.model.ProgrammingDeck;
import com.example.demo.model.Robot;

import java.util.List;

/**
 * Everything ActiveGame tracks per player, in one object. Replaces five parallel
 * player-id-keyed maps that could drift apart. Package-private: ActiveGame's
 * public API is unchanged.
 */
final class PlayerState {

    private final Robot robot;
    private final ProgrammingDeck deck;
    private int nextCheckpoint = 1;
    private List<CardType> submittedRegisters; // null until submitted this round
    private boolean ready;

    PlayerState(Robot robot, ProgrammingDeck deck) {
        this.robot = robot;
        this.deck = deck;
    }

    Robot robot() { return robot; }
    ProgrammingDeck deck() { return deck; }

    int nextCheckpoint() { return nextCheckpoint; }
    void advanceCheckpoint() { nextCheckpoint++; }

    boolean hasSubmitted() { return submittedRegisters != null; }
    List<CardType> submittedRegisters() { return submittedRegisters; }
    void submit(List<CardType> registers) { submittedRegisters = registers; }

    void setReady(boolean ready) { this.ready = ready; }

    /** New round: registers and readiness start over. */
    void startNewRound() {
        submittedRegisters = null;
        ready = false;
    }
}
