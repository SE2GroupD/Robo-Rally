package com.groupd.roborally.game.service.engine;

import com.groupd.roborally.game.model.ActivationStep;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.CardType;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PhaseReplay;
import com.groupd.roborally.game.model.PlayerDecks;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.Position;
import com.groupd.roborally.game.model.RegisterReplay;
import com.groupd.roborally.game.model.Robot;
import com.groupd.roborally.game.model.RobotActionSnapshot;
import com.groupd.roborally.game.model.RobotSnapshot;
import com.groupd.roborally.game.model.RoundReplay;
import com.groupd.roborally.game.model.RoundResolution;
import com.groupd.roborally.game.model.CheckpointEvent;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Programming and activation rules for one game.
 * Callers own synchronization; this class has no transport or storage dependencies.
 */
public final class GameEngine {
    private static final int HAND_SIZE = 9;
    private final MovementResolver movementResolver = new MovementResolver();

    public List<Card> dealHand(GameSession session, String playerId) {
        if (session.isOver()) throw new IllegalStateException("The match is already complete.");
        PlayerMat playerMat = session.getPlayerMat(playerId);
        if (playerMat.isLockedIn()) return List.of();
        if (playerMat.getCurrentHand().isEmpty()) return playerMat.drawCards(HAND_SIZE);
        return new ArrayList<>(playerMat.getCurrentHand());
    }

    public void submitRegisters(GameSession session, String playerId, List<CardType> input) {
        List<CardType> registerTypes = new ArrayList<>(input);
        if (registerTypes.size() != 5 || registerTypes.contains(null)) {
            throw new IllegalArgumentException("Exactly 5 non-null registers are required.");
        }
        List<Card> registers = Card.allOf(registerTypes);
        PlayerMat.validateFirstRegister(registers);
        if (session.isOver()) throw new IllegalStateException("The match is already complete.");
        PlayerMat playerMat = session.getPlayerMat(playerId);
        if (playerMat.isLockedIn()) throw new IllegalStateException("Registers are already locked in for this round.");
        if (playerMat.getCurrentHand().isEmpty()) throw new IllegalStateException("No hand has been dealt yet.");
        playerMat.discardRemainingHand(registers);
        session.submitRegisters(playerId, registers);
        if (session.haveAllPlayersSubmitted()) startRound(session);
    }

    /** Completes all unfinished programs before starting activation. */
    public void completeUnsubmittedPrograms(GameSession session) {
        for (String playerId : session.getRobots().keySet()) {
            PlayerMat mat = session.getPlayerMat(playerId);
            if (mat.isLockedIn()) continue;
            if (mat.getCurrentHand().isEmpty()) dealHand(session, playerId);
            List<Card> draft = session.getProgramDraft(playerId);
            List<Integer> autoIndexes = java.util.stream.IntStream.range(0, draft.size())
                    .filter(i -> draft.get(i) == null).boxed().toList();
            List<Card> completed = mat.completeProgramAtTimeout(draft);
            session.setAutoProgram(playerId, Card.typesOf(completed), autoIndexes);
            session.submitRegisters(playerId, completed);
        }
        if (session.haveAllPlayersSubmitted()) startRound(session);
    }

    /** The player's pick for the Weasel or Sandbox Routine the round is waiting on. */
    public void chooseAction(GameSession session, String playerId, CardType choice) {
        RoundResolution round = session.getActiveRound();
        Robot robot = session.getRobots().get(playerId);
        if (round == null || robot == null) throw new IllegalStateException("There is no choice to make right now.");
        round.choose(robot, choice == null ? null : Card.of(choice));
        continueRound(session);
    }

    /** The player of a rebooted robot picks which way it faces. */
    public void chooseRebootDirection(GameSession session, String playerId, Direction direction) {
        RoundResolution round = session.getActiveRound();
        Robot robot = session.getRobots().get(playerId);
        if (round == null || robot == null) throw new IllegalStateException("There is no choice to make right now.");
        round.chooseRebootDirection(robot, direction);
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
        session.startResolution(round, new RoundReplay(session.getRound(), captureRobotStates(session), List.of(), List.of()));
        continueRound(session);
    }

    private void continueRound(GameSession session) {
        RoundResolution round = session.getActiveRound();
        RoundReplay soFar = session.getLastResolution();
        Map<Integer, List<PhaseReplay>> phasesByRegister = new TreeMap<>();
        AtomicReference<List<RobotSnapshot>> previous = new AtomicReference<>(captureRobotStates(session));
        PlayerDecks decks = new SessionPlayerDecks(session);

        movementResolver.advance(session.getGameMap(), round, decks, (registerNumber, phase, cardsPlayed) -> {
            List<CheckpointEvent> checkpointEvents = List.of();
            if (phase == ActivationStep.GEAR) {
                checkpointEvents = session.claimCheckpointsForRobots();
            }
            RoundResolution.StepEvents events = round.drainStepEvents();
            List<RobotSnapshot> now = captureRobotStates(session);
            // Always keep cards; keep board phases when movement, damage, lasers or checkpoint claims occurred.
            boolean somethingHappened = !now.equals(previous.get()) || !events.damage().isEmpty()
                    || !events.rebooted().isEmpty() || !events.beams().isEmpty() || !checkpointEvents.isEmpty();
            if (phase == ActivationStep.CARD || somethingHappened) {
                List<RobotActionSnapshot> robotSteps = round.getProgrammed().keySet().stream()
                        .map(robot -> {
                            Card card = cardsPlayed.get(robot);
                            Card replacement = card == null ? null : round.getReplacement(robot); // set only for a damage card, or an Again after a Trojan Horse
                            boolean rebooted = events.rebooted().containsKey(robot);
                            Position fell = events.rebooted().get(robot); // null for a Worm: it reboots without falling
                            return new RobotActionSnapshot(
                                    robot.getPlayerId(),
                                    card == null ? null : card.type(),
                                    robot.getPosition().x(),
                                    robot.getPosition().y(),
                                    robot.getDirection(),
                                    replacement == null ? null : replacement.type(),
                                    events.damage().getOrDefault(robot, 0),
                                    rebooted,
                                    fell == null ? null : fell.x(),
                                    fell == null ? null : fell.y());
                        })
                        .toList();
                phasesByRegister.computeIfAbsent(registerNumber, registerIndex -> new ArrayList<>())
                        .add(new PhaseReplay(phase, robotSteps, checkpointEvents, events.beams()));
                previous.set(now);
            }
        }, () -> !session.hasWinner());

        List<RegisterReplay> steps = new ArrayList<>(soFar.steps());
        phasesByRegister.forEach((registerNumber, phases) -> steps.add(new RegisterReplay(registerNumber, phases)));
        RoundReplay resolution = new RoundReplay(soFar.round(), soFar.startingRobots(), steps, round.getRevealedRegisters());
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
