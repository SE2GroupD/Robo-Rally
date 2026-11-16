-- US55 - Game Snapshots. Apply once to the game database with a schema owner.
-- The backend does not execute this file at startup.
CREATE TABLE IF NOT EXISTS public.game_snapshots (
    game_id UUID PRIMARY KEY,
    version INTEGER NOT NULL,
    snapshot_json TEXT NOT NULL,
    saved_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);