-- The owner's feedback on Oak itself (spec docs/superpowers/specs/2026-11-26-feedback-design.md): notes saved with
-- the "Felt off" shortcut, and verdicts on proposed sound changes heard in Settings › Listening pass.
--
-- New tables only. Status-like text columns carry no CHECK a later change would have to widen; the routes validate
-- them against the `@oak/api` enums. Both tables are about Oak, not the learner's progress: a data reset keeps them
-- (services/backup.ts `RESET_KEEPS`), a backup import replaces them like every other table.

-- One note per "Felt off": what the owner wrote, where they were (route and page title), what the tutor knew they
-- were looking at (subject title, lesson and step, the editor's code, the last check), any extras the page knew
-- (`context_json`), and the last few errors the page logged (`errors_json`, a JSON array of strings).
CREATE TABLE felt_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  note TEXT NOT NULL,
  route TEXT NOT NULL,
  page_title TEXT NOT NULL,
  subject_title TEXT,
  lesson_id TEXT,
  step_id TEXT,
  code TEXT,
  last_result_json TEXT,
  context_json TEXT,
  errors_json TEXT NOT NULL DEFAULT '[]',
  app_version TEXT NOT NULL,
  content_version TEXT,
  status TEXT NOT NULL DEFAULT 'open'
) STRICT;

-- One verdict per proposal (`content/proposals`): keep what plays now, adopt the proposed change, or neither. `hash`
-- is the proposal's hash (both codes) when it was heard: the verdict is stale once either side changes.
CREATE TABLE proposal_marks (
  ref TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  verdict TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
) STRICT;
