-- Personal goals belong to the learner. A reset clears them and a backup carries the checklist,
-- pin and original baseline alongside the course records that determine current progress.
CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT NOT NULL,
  kind TEXT NOT NULL,
  target_date TEXT,
  target INTEGER CHECK (target BETWEEN 1 AND 365),
  steps_json TEXT NOT NULL CHECK (json_valid(steps_json) AND json_type(steps_json) = 'array'),
  source TEXT,
  sketch_id TEXT REFERENCES sketches (id) ON DELETE SET NULL,
  baseline INTEGER NOT NULL CHECK (baseline >= 0),
  pinned INTEGER NOT NULL CHECK (pinned IN (0, 1)),
  revision INTEGER NOT NULL CHECK (revision > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX goals_one_pin ON goals (pinned) WHERE pinned = 1;
CREATE INDEX goals_sketch ON goals (sketch_id) WHERE sketch_id IS NOT NULL;
