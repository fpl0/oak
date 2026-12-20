-- Milestone 1 & 4: SRS leech rehab state and lifelong practice routines.

CREATE TABLE srs_leeches (
  card_id TEXT PRIMARY KEY REFERENCES srs_cards (card_id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('open', 'in_rehab', 'resolved', 'shelved')),
  triggered_at TEXT NOT NULL,
  consecutive_again INTEGER NOT NULL DEFAULT 0,
  leech_count INTEGER NOT NULL DEFAULT 1,
  cooldown_until TEXT,
  confusion_json TEXT,
  resolved_at TEXT,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX srs_leeches_status ON srs_leeches (status, triggered_at);

CREATE TABLE practice_routines (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
  days_mask INTEGER NOT NULL DEFAULT 127 CHECK (days_mask BETWEEN 0 AND 127),
  blocks_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
