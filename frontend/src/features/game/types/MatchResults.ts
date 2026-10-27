export interface RaceStanding {
  playerId: string;
  playerName: string;
  robotName?: string | null;
  avatarId: number | null;
  completedCheckpoints: number;
  rank: number;
}

export interface MatchResults {
  winnerId: string;
  courseName: string;
  round: number;
  totalCheckpoints: number;
  standings: RaceStanding[];
}
