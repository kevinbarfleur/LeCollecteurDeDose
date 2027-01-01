-- The gift of Merry Vaalmas stays open one more week, December 31, 2026: until January 8 included, in Paris.
-- Only the first date is moved: a date changed since then is kept.
UPDATE collector.event_gifts SET closes_at = timestamp '2027-01-09 00:00' AT TIME ZONE 'Europe/Paris'
WHERE id = 'merry-vaalmas-2026' AND closes_at = timestamp '2027-01-02 00:00' AT TIME ZONE 'Europe/Paris';
