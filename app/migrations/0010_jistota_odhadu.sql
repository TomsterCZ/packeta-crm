-- Zásilky celé firmy jsou vždy odhad: jak moc si jím jsme jistí (30, 60 nebo 90 %).
ALTER TABLE companies ADD COLUMN size_certainty TEXT;
