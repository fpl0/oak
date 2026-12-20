-- Only a new lesson warm-up can seed a quick recall. Earlier reviews stay unassigned.
ALTER TABLE srs_revlog ADD COLUMN fact_session_id TEXT;
ALTER TABLE srs_revlog ADD COLUMN quick_recall_of INTEGER;
CREATE UNIQUE INDEX warmup_fact_once ON srs_revlog(fact_session_id, card_id)
  WHERE fact_session_id IS NOT NULL AND quick_recall_of IS NULL;
CREATE UNIQUE INDEX quick_recall_once ON srs_revlog(quick_recall_of)
  WHERE quick_recall_of IS NOT NULL;
