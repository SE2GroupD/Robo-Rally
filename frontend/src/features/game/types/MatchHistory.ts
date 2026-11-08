export interface MatchHistoryPlayer {
  playerId: string;
  playerName: string;
  avatarId: number | null;
  robotName: string | null;
  rank: number;
  completedCheckpoints: number;
  won: boolean;
}

export interface MatchHistoryItem {
  matchId: string;
  roomCode: string;
  mapId: string;
  mapName: string;
  training: boolean;
  playedAt: string;
  rounds: number;
  totalCheckpoints: number;
  status: 'COMPLETED' | 'STOPPED';
  winnerPlayerId: string | null;
  winnerPlayerName: string | null;
  myResult: MatchHistoryPlayer | null;
  standings: MatchHistoryPlayer[];
}
