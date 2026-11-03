package com.example.demo.game.domain;

import java.util.*;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Programming and activation rules for one game (Game in domainModel.md).
 * Callers own synchronization; this class has no transport or storage dependencies.
 */
public final class GameEngine {
    private static final int HAND_SIZE = 9;
    private final MovementResolver movementResolver = new MovementResolver();

    public List<CardType> dealHand(GameSession session, String playerId) {
        if (session.isOver()) throw new IllegalStateException("The match is already complete.");
        ProgrammingDeck deck = session.getDeck(playerId);
        if (deck.isLockedIn()) return List.of();
        if (deck.getCurrentHand().isEmpty()) return deck.drawCards(HAND_SIZE);
        return new ArrayList<>(deck.getCurrentHand());
    }

    public void submitRegisters(GameSession session, String playerId, List<CardType> input) {
        List<CardType> registers = new ArrayList<>(input);
        if (registers.size() != 5 || registers.contains(null)) {
            throw new IllegalArgumentException("Exactly 5 non-null registers are required.");
        }
        if (session.isOver()) throw new IllegalStateException("The match is already complete.");
        ProgrammingDeck deck = session.getDeck(playerId);
        if (deck.isLockedIn()) throw new IllegalStateException("Registers are already locked in for this round.");
        if (deck.getCurrentHand().isEmpty()) throw new IllegalStateException("No hand has been dealt yet.");
        deck.discardRemainingHand(registers);
        session.submitRegisters(playerId, registers);
        if (session.allPlayersHaveSubmitted()) startRound(session);
    }

    public void chooseAction(GameSession session, String playerId, CardType choice) {
        RoundResolution round = session.getActiveRound();
        if (round == null) throw new IllegalStateException("There is no choice to make right now.");
        round.choose(session.getRobots().get(playerId), choice);
        continueRound(session);
    }

    public void removePlayer(GameSession session, String playerId) {
        session.removePlayer(playerId);
        if (session.isOver()) return;
        if (session.getRobots().size() < 2) {
            session.stop();
        } else if (session.getActiveRound() != null) {
            continueRound(session);
        } else if (session.allPlayersHaveSubmitted()) {
            startRound(session);
        }
    }

    private void startRound(GameSession session) {
        RoundResolution round = new RoundResolution(session.buildResolutionInput());
        session.startResolution(round, new RoundReplay(session.getRound(), robotStates(session), List.of()));
        continueRound(session);
    }

    private void continueRound(GameSession session) {
        RoundResolution round = session.getActiveRound();
        RoundReplay soFar = session.getLastResolution();
        Map<Integer, List<PhaseReplay>> phasesByRegister = new TreeMap<>();
        AtomicReference<List<RobotSnapshot>> previous = new AtomicReference<>(robotStates(session));

        movementResolver.advance(session.getBoard(), round, (registerNumber, phase, cardsPlayed) -> {
            if (phase == ResolutionPhase.GEAR) {
                session.claimCheckpointsForRobots();
            }
            List<RobotSnapshot> now = robotStates(session);
            // Always keep the CARD phase; keep later phases only if something moved or turned.
            if (phase == ResolutionPhase.CARD || !now.equals(previous.get())) {
                List<RobotActionSnapshot> robotSteps = round.getProgrammed().keySet().stream()
                        .map(r -> new RobotActionSnapshot(
                                r.getPlayerId(),
                                cardsPlayed.get(r),
                                r.getPosition().x(),
                                r.getPosition().y(),
                                r.getDirection()))
                        .toList();
                phasesByRegister.computeIfAbsent(registerNumber, k -> new ArrayList<>())
                        .add(new PhaseReplay(phase, robotSteps));
                previous.set(now);
            }
        }, () -> !session.hasWinner());

        List<RegisterReplay> steps = new ArrayList<>(soFar.steps());
        phasesByRegister.forEach((registerNumber, phases) -> steps.add(new RegisterReplay(registerNumber, phases)));
        RoundReplay resolution = new RoundReplay(soFar.round(), soFar.startingRobots(), steps);
        if (!round.isFinished()) {
            session.showResolutionSoFar(resolution);
            return;
        }

        // Played cards go to the discard pile here (prepareForNextRound) - and only here.
        for (String playerId : session.getRobots().keySet()) {
            session.getDeck(playerId).prepareForNextRound();
        }
        session.finishRound(resolution);
    }

    private List<RobotSnapshot> robotStates(GameSession session) {
        return session.getRobots().values().stream()
                .map(r -> new RobotSnapshot(r.getPlayerId(), r.getPosition().x(), r.getPosition().y(), r.getDirection()))
                .toList();
    }
}
