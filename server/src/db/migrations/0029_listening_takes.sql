-- One record per writing take, including attempts between review dates.
-- A scheduled result alone cannot tell us how a first attempt went.
-- Leave older dates intact, without inventing a first match.
-- Carry forward unfinished retries so completing them after upgrade keeps their earlier help.
CREATE TABLE listening_takes (
  unit TEXT NOT NULL CHECK (
    unit GLOB 'U0[1-9]' OR unit GLOB 'U1[0-7]' OR unit GLOB 'J[1-5]'
    OR unit GLOB 'R[1-3]' OR unit GLOB 'A[1-2]' OR unit GLOB 'R2.L0[1-3]' OR unit IN ('U07.L09', 'U13.L04', 'U01.L08', 'U13.L06', 'R2.58', 'R2.98', 'R2.98i', 'U05.L02', 'U12.L02', 'U16.L03')
  ),
  take INTEGER NOT NULL CHECK (take BETWEEN 0 AND 31),
  first_day TEXT NOT NULL CHECK (date(first_day) IS first_day),
  matched_day TEXT CHECK (matched_day IS NULL OR date(matched_day) IS matched_day),
  result TEXT NOT NULL CHECK (result IN ('independent', 'guided', 'retry')),
  supports_mask INTEGER CHECK (supports_mask BETWEEN 0 AND 1023),
  start_mode TEXT CHECK (start_mode IN ('blank', 'starter')),
  CHECK ((result = 'retry') = (matched_day IS NULL)),
  PRIMARY KEY (unit, take)
) STRICT;
INSERT INTO listening_takes (unit, take, first_day, matched_day, result, supports_mask, start_mode)
  SELECT unit, take, last_day, NULL, 'retry', supports_mask, start_mode
  FROM listening_recall
  WHERE task = 'write' AND last_result = 'retry';
