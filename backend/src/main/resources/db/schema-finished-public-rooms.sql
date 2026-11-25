-- US57. Apply to the game database as its schema owner before deploying the backend.
CREATE TABLE IF NOT EXISTS public.finished_public_rooms (
    game_id UUID PRIMARY KEY,
    room_name TEXT NOT NULL,
    host_player_name TEXT NOT NULL,
    player_count INTEGER NOT NULL,
    capacity INTEGER NOT NULL,
    finished_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finished_public_rooms_recent
    ON public.finished_public_rooms (finished_at DESC, game_id DESC);
