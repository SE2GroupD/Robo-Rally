-- Apply to the game database with the same process used for the other db/schema-*.sql files.
CREATE TABLE IF NOT EXISTS public.custom_maps (
    map_id VARCHAR(64) PRIMARY KEY,
    owner_id VARCHAR(128) NOT NULL,
    name VARCHAR(60) NOT NULL,
    layout_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS custom_maps_owner_created_idx
    ON public.custom_maps (owner_id, created_at);
