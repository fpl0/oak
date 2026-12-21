-- Performance indexes for hot queries identified by EXPLAIN QUERY PLAN.
CREATE INDEX IF NOT EXISTS drill_trials_family ON drill_trials (family_id, id);
CREATE INDEX IF NOT EXISTS drill_sessions_finished ON drill_sessions (finished_at) WHERE finished_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS drill_sessions_session ON drill_sessions (session_id, warmup_item_id);
CREATE INDEX IF NOT EXISTS drill_sessions_started ON drill_sessions (started_at);
CREATE INDEX IF NOT EXISTS srs_revlog_reviewed_at ON srs_revlog (reviewed_at, card_id);
CREATE INDEX IF NOT EXISTS evidence_source ON evidence (source_id, source_kind);
CREATE INDEX IF NOT EXISTS sketches_origin ON sketches (origin_kind, origin_id, archived, updated_at DESC);
CREATE INDEX IF NOT EXISTS sketches_active_updated ON sketches (archived, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS sketch_versions_created ON sketch_versions (created_at, sketch_id);
CREATE INDEX IF NOT EXISTS sessions_map_item ON sessions (map_item_id) WHERE map_item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sessions_started ON sessions (started_at);
CREATE INDEX IF NOT EXISTS album_tracks_capstone ON album_tracks (capstone_id) WHERE capstone_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS tutor_cards_conv ON tutor_cards (conversation_id, created_at, id);
