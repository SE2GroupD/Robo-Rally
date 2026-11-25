package com.groupd.roborally.game.dto.response;

import java.util.List;
import java.util.Map;

public class GameSnapshotResponse {

    public static final int CURRENT_VERSION = 1;

    public int version;
    public String gameId;
    public String mapId;
    public int round;
    public String roomCode;
    public String hostPlayerId;
    public boolean training;
    public int maxPlayers;
    public boolean wormInStartingDecks; // absent in older snapshots, so false
    public boolean trojanHorseInStartingDecks; // likewise
    public List<RobotDto> robots;
    public Map<String, Integer> checkpoints;
    public Map<String, PlayerMatDto> playerMats;

    public static class RobotDto {
        public String playerId;
        public String playerName;
        public Integer avatarId;
        public String robotName;
        public int x, y;
        public String direction;
        public int startX, startY;
    }

    public static class PlayerMatDto {
        public List<String> drawPile;
        public List<String> discardPile;
        public List<String> hand;
        public List<String> lockedRegisters;
        public boolean lockedIn;
    }
}