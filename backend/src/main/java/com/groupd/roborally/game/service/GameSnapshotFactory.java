package com.groupd.roborally.game.service;

import com.groupd.roborally.game.dto.response.WinnerResultResponse;
import com.groupd.roborally.game.dto.response.PlayerHandResultResponse;
import com.groupd.roborally.game.dto.response.AntennaResultResponse;
import com.groupd.roborally.game.dto.response.GameStateResultResponse;
import com.groupd.roborally.game.dto.response.CheckpointProgressResultResponse;
import com.groupd.roborally.game.dto.response.PendingChoiceResultResponse;
import com.groupd.roborally.game.dto.response.PauseStateResultResponse;
import com.groupd.roborally.game.model.RobotSnapshot;
import com.groupd.roborally.game.model.Card;
import com.groupd.roborally.game.model.ChoiceKind;
import com.groupd.roborally.game.model.Direction;
import com.groupd.roborally.game.model.GameMap;
import com.groupd.roborally.game.model.PlayerMat;
import com.groupd.roborally.game.model.GameSession;
import com.groupd.roborally.game.model.PauseState;
import com.groupd.roborally.game.model.RoundResolution;
import java.util.*;

/**
 * Captures responses while the application holds the room coordination lock.
 */
public final class GameSnapshotFactory {
        private GameSnapshotFactory() {
        }

        public static PlayerHandResultResponse createPlayerHandResult(String playerId, PlayerMat playerMat,
                        List<Card> hand, GameSession session) {
                return new PlayerHandResultResponse(playerId, Card.typesOf(hand), playerMat.getDrawPileSize(),
                                playerMat.getDiscardPileSize(),
                                Card.typesOf(playerMat.getLockedRegisters()), playerMat.isLockedIn(),
                                session.getProgramDraft(playerId).stream().map(card -> card == null ? null : card.type()).toList(),
                                session.getAutoProgram(playerId), session.getAutoRegisterIndexes(playerId), session.getAutoProgramRound(playerId));
        }

        public static GameStateResultResponse createGameStateResult(UUID gameId, GameSession session) {
                return createGameStateResult(gameId, session, List.of());
        }

        public static GameStateResultResponse createGameStateResult(
                        UUID gameId, GameSession session, List<String> disconnectedPlayerIds) {
                List<String> lockedIn = session.getRobots().keySet().stream()
                                .filter(id -> session.getPlayerMat(id).isLockedIn())
                                .toList();
                GameMap gameMap = session.getGameMap();
                return new GameStateResultResponse(
                                gameId,
                                gameMap.getWidth(),
                                gameMap.getHeight(),
                                session.getRobots().values().stream()
                                                .map(robot -> new RobotSnapshot(robot.getPlayerId(),
                                                                robot.getPosition().x(), robot.getPosition().y(),
                                                                robot.getDirection()))
                                                .toList(),
                                gameMap.getSpecialTiles(),
                                session.getRound(),
                                lockedIn,
                                disconnectedPlayerIds == null ? List.of() : disconnectedPlayerIds,
                                getCheckpointProgress(session),
                                countCheckpoints(gameMap),
                                getWinner(session),
                                session.isStopped(),
                                session.getLastResolution(),
                                session.getReplayHistory(),
                                getPendingChoices(session),
                                gameMap.getLayout(),
                                gameMap.getAntenna().map(AntennaResultResponse::mapToAntennaResultResponse)
                                                .orElse(null),
                                session.getRevision(),
                                session.getReadyPlayers(),
                                session.getRegisterCounts(),
                                session.getTimedOutChoicePlayerId(),
                                session.getTimedOutChoiceCard(),
                                getPauseStateResult(session), session.getProgrammingDeadline());
        }

        private static PauseStateResultResponse getPauseStateResult(GameSession session) {
                PauseState pause = session.getPauseState();
                if (pause == null) {
                        return null;
                }
                return new PauseStateResultResponse(
                                pause.getRound(),
                                pause.getRequestedByPlayerId(),
                                pause.getStatus(),
                                pause.getVotes(),
                                pause.getVoteEndsAt() == null ? null : pause.getVoteEndsAt().toEpochMilli(),
                                pause.getRequestedResumeAt() == null ? null : pause.getRequestedResumeAt().toEpochMilli(),
                                pause.getPauseEndsAt() == null ? null : pause.getPauseEndsAt().toEpochMilli(),
                                List.copyOf(pause.getResumeReadyPlayerIds()),
                                session.hasPausedInCurrentRound());
        }

        private static List<PendingChoiceResultResponse> getPendingChoices(GameSession session) {
                RoundResolution round = session.getActiveRound();
                if (round == null)
                        return List.of();
                return round.getPlayersAwaitingChoice().stream()
                                .map(robot -> {
                                        if (round.isWaitingForRebootDirection(robot)) {
                                                return new PendingChoiceResultResponse(robot.getPlayerId(),
                                                                round.getNextRegister(), null,
                                                                List.of(), ChoiceKind.REBOOT_DIRECTION,
                                                                List.of(Direction.values()));
                                        }
                                        Card card = round.getCardAwaitingChoice(robot);
                                        return new PendingChoiceResultResponse(
                                                        robot.getPlayerId(),
                                                        round.getNextRegister(),
                                                        card.type(),
                                                        Card.typesOf(RoundResolution.CHOICES.get(card)), ChoiceKind.CARD, List.of(),
                                                        session.getChoiceDeadline() == null ? null : session.getChoiceDeadline().expiresAt(), session.getChoicePresentationId());
                                })
                                .toList();
        }

        private static List<CheckpointProgressResultResponse> getCheckpointProgress(GameSession session) {
                return session.getRobots().keySet().stream()
                                .map(playerId -> new CheckpointProgressResultResponse(
                                                playerId,
                                                session.getNextCheckpointFor(playerId),
                                                session.getCompletedCheckpointsFor(playerId)))
                                .toList();
        }

        private static int countCheckpoints(GameMap gameMap) {
                return (int) gameMap.getSpecialTiles().stream()
                                .map(tile -> tile.checkpointNumber())
                                .filter(number -> number != null)
                                .distinct()
                                .count();
        }

        private static WinnerResultResponse getWinner(GameSession session) {
                return session.getWinnerPlayerId() == null ? null
                                : new WinnerResultResponse(session.getWinnerPlayerId());
        }
}
