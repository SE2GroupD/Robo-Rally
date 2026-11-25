-- US74 - Edit my profile. Apply once to the game database with a schema owner.
-- The backend does not execute this file at startup.

CREATE TABLE IF NOT EXISTS public.player_profiles (
    player_id VARCHAR(128) PRIMARY KEY,
    favourite_robot INTEGER,
    avatar_id INTEGER,
    bio VARCHAR(200),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
