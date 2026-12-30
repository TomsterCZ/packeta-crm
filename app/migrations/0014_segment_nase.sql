-- Segment plyne z našich zásilek. Odhady segmentu podle velikosti celé firmy tím ztrácejí smysl, ruční volba zůstává.
UPDATE companies SET segment_id=NULL, segment_guess=0, version=version+1 WHERE segment_guess=1 AND segment_id IS NOT NULL;
