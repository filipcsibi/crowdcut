-- Where an aftermovie's footage comes from: only the fan's own uploads, only the
-- gallery (other fans' shared footage + official cameras), or a mix of both.
-- `picks` are the gallery clips the fan chose by hand. Safe to re-run.
alter table clips add column if not exists source_mode text not null default 'mix';
alter table clips add column if not exists picks uuid[] not null default '{}';

do $$
begin
  alter table clips add constraint clips_source_mode_check check (source_mode in ('own', 'mix', 'gallery'));
exception when duplicate_object then null;
end $$;

-- Shared footage no longer has to be placed in the show to appear in the gallery:
-- an edit can use it as a cutaway even when it could not be synced.
update footage
   set approved = true
 where source = 'fan' and shared_consent and status in ('synced', 'unmatched')
   and proxy_path is not null and quality >= 0.2 and not approved;
