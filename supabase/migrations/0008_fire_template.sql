-- A second edit format, "fire": the three-act red concert template
-- (worker/src/templates/fire.ts). Safe to re-run.
alter table clips drop constraint if exists clips_format_check;
alter table clips add constraint clips_format_check check (format in ('simple', 'fire'));
alter table clips drop constraint if exists clips_look_check;
alter table clips add constraint clips_look_check check (look in ('mono', 'cinematic', 'retro', 'vibrant', 'fire'));
