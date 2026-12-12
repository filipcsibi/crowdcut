-- Edit formats. A clip now records which format it was cut in and which colour
-- look it uses. The first format is 'simple': subtitles only, plus one look.
-- Safe to re-run.
alter table clips add column if not exists format text not null default 'simple';
alter table clips add column if not exists look text not null default 'cinematic';

do $$
begin
  alter table clips add constraint clips_format_check check (format in ('simple'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table clips add constraint clips_look_check check (look in ('mono', 'cinematic', 'retro', 'vibrant'));
exception when duplicate_object then null;
end $$;
