-- Segment určený odhadem, ne podle sdělení zákazníka.
ALTER TABLE companies ADD COLUMN segment_guess INTEGER NOT NULL DEFAULT 0;
