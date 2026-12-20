-- Optional ear-to-code practice. This schedule never changes a lesson grade or opens a course gate.
CREATE TABLE listening_recall (
  unit TEXT PRIMARY KEY CHECK (
    unit GLOB 'U0[1-9]' OR unit GLOB 'U1[0-7]' OR unit GLOB 'J[1-5]'
    OR unit GLOB 'R[1-3]' OR unit GLOB 'A[1-2]'
  ),
  last_day TEXT NOT NULL CHECK (date(last_day) IS last_day),
  next_day TEXT NOT NULL CHECK (date(next_day) IS next_day AND next_day > last_day),
  last_result TEXT NOT NULL CHECK (last_result IN ('independent', 'guided', 'retry')),
  level INTEGER NOT NULL CHECK (level BETWEEN 0 AND 4)
) STRICT;
