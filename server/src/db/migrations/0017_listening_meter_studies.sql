-- Independent review dates for the three R2 meter studies. The original R2
-- polyrhythm and every previous rebuild and writing record retain their keys.
ALTER TABLE listening_recall RENAME TO listening_before_meter_studies;
CREATE TABLE listening_recall (
  unit TEXT NOT NULL CHECK (
    unit GLOB 'U0[1-9]' OR unit GLOB 'U1[0-7]' OR unit GLOB 'J[1-5]'
    OR unit GLOB 'R[1-3]' OR unit GLOB 'A[1-2]' OR unit GLOB 'R2.L0[1-3]'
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
  PRIMARY KEY (unit, task)
) STRICT;
INSERT INTO listening_recall (unit, task, take, last_day, next_day, last_result, level)
  SELECT unit, task, take, last_day, next_day, last_result, level FROM listening_before_meter_studies;
DROP TABLE listening_before_meter_studies;
