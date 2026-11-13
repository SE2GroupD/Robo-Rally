package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.RoundReplay;
import com.groupd.roborally.game.model.RoundResolution;
import com.groupd.roborally.game.model.PhaseReplay;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.RegisterReplay;
import com.groupd.roborally.game.model.RobotActionSnapshot;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.RobotSnapshot;
import com.groupd.roborally.game.model.CheckpointEvent;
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
        PlayerMat playerMat = session.getPlayerMat(playerId);
        if (playerMat.isLockedIn()) return List.of();
        if (playerMat.getCurrentHand().isEmpty()) return playerMat.drawCards(HAND_SIZE);
        return new ArrayList<>(playerMat.getCurrentHand());
    }

    public void submitRegisters(GameSession session, String playerId, List<CardType> input) {
        List<CardType> registers = new ArrayList<>(input);
        if (registers.size() != 5 || registers.contains(null)) {
            throw new IllegalArgumentException("Exactly 5 non-null registers are required.");
        }
        if (session.isOver()) throw new IllegalStateException("The match is already complete.");
        PlayerMat playerMat = session.getPlayerMat(playerId);
        if (playerMat.isLockedIn()) throw new IllegalStateException("Registers are already locked in for this round.");
        if (playerMat.getCurrentHand().isEmpty()) throw new IllegalStateException("No hand has been dealt yet.");
        playerMat.discardRemainingHand(registers);
        session.submitRegisters(playerId, registers);
        if (session.haveAllPlayersSubmitted()) startRound(session);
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
        } else if (session.haveAllPlayersSubmitted()) {
            startRound(session);
        }
    }

    private void startRound(GameSession session) {
        RoundResolution round = new RoundResolution(session.buildResolutionInput());
        session.startResolution(round, new RoundReplay(session.getRound(), captureRobotStates(session), List.of()));
        continueRound(session);
    }

    private void continueRound(GameSession session) {
        RoundResolution round = session.getActiveRound();
        RoundReplay soFar = session.getLastResolution();
        Map<Integer, List<PhaseReplay>> phasesByRegister = new TreeMap<>();
        AtomicReference<List<RobotSnapshot>> previous = new AtomicReference<>(captureRobotStates(session));

        movementResolver.advance(session.getGameMap(), round, (registerNumber, phase, cardsPlayed) -> {
            List<CheckpointEvent> checkpointEvents = List.of();
            if (phase == ActivationStep.GEAR) {
                checkpointEvents = session.claimCheckpointsForRobots();
            }
            List<RobotSnapshot> now = captureRobotStates(session);
            // Always keep cards and checkpoint claims; keep other board effects when a robot moved or turned.
            if (phase == ActivationStep.CARD || !checkpointEvents.isEmpty() || !now.equals(previous.get())) {
                List<RobotActionSnapshot> robotSteps = round.getProgrammed().keySet().stream()
                        .map(robot -> new RobotActionSnapshot(
                                robot.getPlayerId(),
                                cardsPlayed.get(robot),
                                robot.getPosition().x(),
                                robot.getPosition().y(),
                                robot.getDirection()))
                        .toList();
                phasesByRegister.computeIfAbsent(registerNumber, registerIndex -> new ArrayList<>())
                        .add(new PhaseReplay(phase, robotSteps, checkpointEvents));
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
            session.getPlayerMat(playerId).prepareForNextRound();
        }
        session.finishRound(resolution);
    }

    private List<RobotSnapshot> captureRobotStates(GameSession session) {
        return session.getRobots().values().stream()
                .map(robot -> new RobotSnapshot(robot.getPlayerId(), robot.getPosition().x(), robot.getPosition().y(), robot.getDirection()))
                .toList();
    }
}
