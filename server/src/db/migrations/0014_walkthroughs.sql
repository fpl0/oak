CREATE TABLE walkthrough_progress (
  walkthrough_id TEXT PRIMARY KEY,
  sketch_id TEXT NOT NULL REFERENCES sketches(id) ON DELETE CASCADE,
  step INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE walkthrough_tracks (
  track_id TEXT PRIMARY KEY REFERENCES album_tracks(id) ON DELETE CASCADE,
  walkthrough_id TEXT NOT NULL
) STRICT;
