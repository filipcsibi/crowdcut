-- Accounts: email + password through Supabase Auth, no email confirmation.
-- A creator row is the public profile; user_id ties it to the login. Rows made
-- before accounts existed keep user_id null. Safe to re-run.
alter table creators add column if not exists user_id uuid;

-- Separate from the column so it is added whether or not the column already existed.
do $$
begin
  alter table creators add constraint creators_user_fk foreign key (user_id) references auth.users (id) on delete cascade;
exception when duplicate_object then null;
end $$;

create unique index if not exists creators_user_idx on creators (user_id) where user_id is not null;
-- Usernames are unique among accounts, whatever the letter case.
create unique index if not exists creators_username_idx on creators (lower(handle)) where user_id is not null;
