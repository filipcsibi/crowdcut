-- What the fan says is in the clip: an artist or a short title. Typed by hand at
-- upload, shown and searched in the gallery. Safe to re-run.
alter table footage add column if not exists title text;
