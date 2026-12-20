-- The scheduled attempt remembers whether Oak supplied the starting line.
-- Earlier reviews and gap fills have no such evidence.
ALTER TABLE listening_recall ADD COLUMN start_mode TEXT
  CHECK (start_mode IS NULL OR (task = 'write' AND start_mode IN ('blank','starter')));
