-- US49 - Match History. Apply once to the game database with a schema owner.
-- The backend does not execute this file at startup.

CREATE TABLE IF NOT EXISTS public.matches (
    id UUID PRIMARY KEY,
    room_code VARCHAR(16),
    map_id VARCHAR(64),
    map_name VARCHAR(128),
    training BOOLEAN NOT NULL DEFAULT FALSE,
    rounds INTEGER NOT NULL,
    total_checkpoints INTEGER NOT NULL,
    status VARCHAR(32) NOT NULL,
    winner_player_id VARCHAR(128),
    winner_player_name VARCHAR(128),
    played_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    replay_json TEXT
);

-- Safe to rerun when upgrading an existing US49 schema.
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS replay_json TEXT;

CREATE TABLE IF NOT EXISTS public.match_players (
    id BIGSERIAL PRIMARY KEY,
    match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
    player_id VARCHAR(128) NOT NULL,
    player_name VARCHAR(128) NOT NULL,
    avatar_id INTEGER,
    robot_name VARCHAR(64),
    final_rank INTEGER NOT NULL,
    completed_checkpoints INTEGER NOT NULL,
    winner BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_matches_played_at ON public.matches(played_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_players_player_id ON public.match_players(player_id);
CREATE INDEX IF NOT EXISTS idx_match_players_match_id ON public.match_players(match_id);
