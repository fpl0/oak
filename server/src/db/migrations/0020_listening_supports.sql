-- WRITING_SUPPORTS in @oak/api. NULL on old attempts and rebuilds.
-- Zero records a new, unassisted listen. No notes or recording data.
ALTER TABLE listening_recall ADD COLUMN supports_mask INTEGER
  CHECK (supports_mask IS NULL OR (task = 'write' AND typeof(supports_mask) = 'integer' AND supports_mask BETWEEN 0 AND 63));

