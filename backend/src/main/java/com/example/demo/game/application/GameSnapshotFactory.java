package com.example.demo.game.application;

import com.example.demo.game.domain.*;
import java.util.*;

/** Captures responses while the application holds the session lock. */
public final class GameSnapshotFactory {
    private GameSnapshotFactory() {}

    public static PlayerHandView hand(String playerId, ProgrammingDeck deck, List<CardType> hand) {
        return new PlayerHandView(playerId, hand, deck.getDrawPileSize(), deck.getDiscardPileSize(),
                new ArrayList<>(deck.getLockedRegisters()), deck.isLockedIn());
    }

    public static GameStateView board(UUID gameId, GameSession session) {
        List<String> lockedIn = session.getRobots().keySet().stream()
                .filter(id -> session.getDeck(id).isLockedIn())
                .toList();
        GameBoard board = session.getBoard();
        return new GameStateView(
                gameId,
                board.getWidth(),
                board.getHeight(),
                session.getRobots().values().stream().map(r -> new RobotSnapshot(r.getPlayerId(),
                        r.getPosition().x(), r.getPosition().y(), r.getDirection())).toList(),
                board.getSpecialTiles(),
                session.getRound(),
                lockedIn,
                checkpointProgress(session),
                totalCheckpoints(board),
                winner(session),
                session.isStopped(),
                session.getLastResolution(),
                pendingChoices(session),
                board.getLayout(),
                board.getAntenna().map(AntennaView::from).orElse(null));
    }

    private static List<PendingChoiceView> pendingChoices(GameSession session) {
        RoundResolution round = session.getActiveRound();
        if (round == null) return List.of();
        return round.waitingFor().stream()
                .map(robot -> {
                    CardType card = round.cardToChoose(robot);
                    return new PendingChoiceView(
                            robot.getPlayerId(),
                            round.getNextRegister(),
                            card,
                            RoundResolution.CHOICES.get(card));
                })
                .toList();
    }

    private static List<CheckpointProgressView> checkpointProgress(GameSession session) {
        return session.getRobots().keySet().stream()
                .map(playerId -> new CheckpointProgressView(
                        playerId,
                        session.getNextCheckpointFor(playerId),
                        session.getCompletedCheckpointsFor(playerId)))
                .toList();
    }

    private static int totalCheckpoints(GameBoard board) {
        return (int) board.getSpecialTiles().stream()
                .map(tile -> tile.checkpointNumber())
                .filter(number -> number != null)
                .distinct()
                .count();
    }

    private static WinnerView winner(GameSession session) {
        return session.getWinnerPlayerId() == null ? null : new WinnerView(session.getWinnerPlayerId());
    }
}
