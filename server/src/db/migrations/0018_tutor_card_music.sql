-- Preserve the time signature, key and tempo that shaped the example.
-- Existing cards retain their original 4/4 playback defaults.
ALTER TABLE tutor_cards ADD COLUMN music_json TEXT;
