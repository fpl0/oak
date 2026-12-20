-- Some early version 27 databases limited the mask to nine listening tools.
-- The tenth bit records a piano comparison. Keep every combination, including
-- unknown supports on older takes and all dates earned on those installations.
ALTER TABLE listening_recall RENAME TO listening_before_jump;
CREATE TABLE listening_recall (
  unit TEXT NOT NULL CHECK (
    unit GLOB 'U0[1-9]' OR unit GLOB 'U1[0-7]' OR unit GLOB 'J[1-5]'
    OR unit GLOB 'R[1-3]' OR unit GLOB 'A[1-2]' OR unit GLOB 'R2.L0[1-3]' OR unit IN ('U07.L09', 'U13.L04', 'U01.L08', 'U13.L06', 'R2.58', 'R2.98', 'R2.98i', 'U05.L02', 'U12.L02', 'U16.L03')
  ),
  task TEXT NOT NULL CHECK (task IN ('rebuild', 'write')),
  take INTEGER CHECK (
    (task = 'rebuild' AND take IS NULL) OR
    (task = 'write' AND take IS NOT NULL AND take BETWEEN 0 AND 31)
  ),
  last_day TEXT NOT NULL CHECK (date(last_day) IS last_day),
  next_day TEXT NOT NULL CHECK (date(next_day) IS next_day AND next_day > last_day),
  last_result TEXT NOT NULL CHECK (last_result IN ('independent', 'guided', 'retry')),
  level INTEGER NOT NULL CHECK (level BETWEEN 0 AND 4),
  supports_mask INTEGER CHECK (supports_mask IS NULL OR (task = 'write' AND typeof(supports_mask) = 'integer' AND supports_mask BETWEEN 0 AND 1023)),
  start_mode TEXT CHECK (start_mode IS NULL OR (task = 'write' AND start_mode IN ('blank','starter'))),
  PRIMARY KEY (unit, task)
) STRICT;
INSERT INTO listening_recall (unit, task, take, last_day, next_day, last_result, level, supports_mask, start_mode)
  SELECT unit, task, take, last_day, next_day, last_result, level, supports_mask, start_mode FROM listening_before_jump;
DROP TABLE listening_before_jump;
