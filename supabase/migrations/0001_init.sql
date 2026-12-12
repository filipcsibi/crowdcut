-- CrowdCut schema. Run in the Supabase SQL editor (or `supabase db push`).
--
-- event     = one show: master audio, beat grid, setlist, and every piece of footage
--             placed on a single timeline by audio sync.
-- campaign  = a promotion built on an event's footage (the aftermovie right after the
--             show, "a year ago you were here" at the line-up reveal, ...). It carries
--             the ticket being sold. One event can feed many campaigns.
-- footage   = one camera file: an official camera chunk or a fan's phone clip.
-- clip      = one fan's aftermovie for a campaign.

create extension if not exists pgcrypto;

create table if not exists events (
  id text primary key,
  title text not null,
  subtitle text,
  venue text,
  happened_on date,
  -- Wall-clock time of second 0 of the timeline. Optional. Lets the phone's
  -- capture time narrow the audio search (needed when a DJ replays the same bars).
  starts_at timestamptz,
  cover_url text,
  status text not null default 'draft' check (status in ('draft', 'processing', 'ready', 'failed')),
  master_audio_path text,
  fingerprint_path text,
  duration real,
  bpm real,
  beats jsonb not null default '[]'::jsonb,
  energy jsonb not null default '[]'::jsonb,
  -- Setlist: [{id, label, artist, song, start, end}]
  segments jsonb not null default '[]'::jsonb,
  -- AI highlights: [{id, start, end, type, why, hook_potential}]
  moments jsonb not null default '[]'::jsonb,
  -- Transcript on the timeline: [{w, s, e}]
  words jsonb not null default '[]'::jsonb,
  -- Fan footage with consent is usable in other fans' aftermovies without manual review.
  auto_approve boolean not null default true,
  error text,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists campaigns (
  id text primary key,
  event_id text not null references events (id) on delete cascade,
  title text not null,
  subtitle text,
  theme text not null default 'aftermovie' check (theme in ('aftermovie', 'throwback', 'artist')),
  -- For theme 'artist': only this setlist segment's footage.
  segment_id text,
  cover_url text,
  reward_copy text,
  ticket_name text not null default 'Bilet',
  ticket_description text,
  ticket_price_bani int not null default 59900,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists creators (
  id uuid primary key default gen_random_uuid(),
  handle text not null,
  -- The login this profile belongs to (migration 0006 adds the foreign key to auth.users).
  user_id uuid,
  code text not null unique,
  -- Proves "this browser created this creator". Needed to spend coins; never public.
  secret uuid not null default gen_random_uuid(),
  -- Coins earned in total. Balance = points - what was spent in the shop.
  points int not null default 0,
  level text not null default 'Bronze',
  created_at timestamptz not null default now()
);

create table if not exists clips (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators (id) on delete cascade,
  campaign_id text not null references campaigns (id) on delete cascade,
  -- Hook register (how the on-screen hook and the caption are written).
  template text not null check (template in ('drop', 'karaoke', 'reaction', 'pov')),
  -- Edit format and colour look (see worker/src/looks.ts). More formats will be added.
  format text not null default 'simple',
  look text not null default 'cinematic',
  -- Where the footage comes from: 'own', 'gallery', or a 'mix' of both (migration 0004).
  source_mode text not null default 'mix',
  picks uuid[] not null default '{}',
  n int not null default 0,
  status text not null default 'queued'
    check (status in ('uploading', 'syncing', 'queued', 'picking', 'writing', 'rendering', 'ready', 'failed')),
  hook_text text,
  caption text,
  hashtags text[],
  hook_score int,
  score_reasons text[],
  video_url text,
  -- The edit: {start, end, shots: [{angleId, from, to}], bpm}
  plan jsonb,
  angle_count int,
  -- How many OTHER fans filmed these same seconds (whether or not their footage is used).
  crowd_count int,
  segment_label text,
  -- True when none of the fan's uploads could be placed in the show.
  solo boolean not null default false,
  error text,
  views int not null default 0,
  views_simulated boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists clips_creator_idx on clips (creator_id);
create index if not exists clips_campaign_idx on clips (campaign_id);

create table if not exists footage (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references events (id) on delete cascade,
  -- null = the organiser's official camera
  creator_id uuid references creators (id) on delete cascade,
  source text not null check (source in ('official', 'fan')),
  -- Official cameras are stored in chunks; chunks of one camera share this name.
  camera text,
  -- Artist or short title typed by the fan (migration 0005). Searched in the gallery.
  title text,
  -- The aftermovie this upload was made for.
  clip_id uuid references clips (id) on delete set null,
  source_path text,
  proxy_path text,
  thumb_url text,
  duration real,
  -- Position on the event timeline, set by audio sync.
  t_start real,
  confidence real,
  captured_at timestamptz,
  status text not null default 'uploading'
    check (status in ('uploading', 'queued', 'processing', 'synced', 'unmatched', 'failed')),
  -- The fan agreed that others' aftermovies may use this footage.
  shared_consent boolean not null default false,
  -- May appear in other people's aftermovies (consent + organiser moderation).
  approved boolean not null default false,
  quality real not null default 0.5,
  tags text[],
  error text,
  created_at timestamptz not null default now()
);
create index if not exists footage_event_idx on footage (event_id, status);
create index if not exists footage_clip_idx on footage (clip_id);
create index if not exists footage_creator_idx on footage (creator_id);

-- Whose footage is on screen in which aftermovie: on-screen credit and points.
create table if not exists clip_sources (
  clip_id uuid not null references clips (id) on delete cascade,
  footage_id uuid not null references footage (id) on delete cascade,
  creator_id uuid references creators (id) on delete cascade,
  seconds real not null default 0,
  primary key (clip_id, footage_id)
);
create index if not exists clip_sources_creator_idx on clip_sources (creator_id);

create table if not exists sales (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators (id) on delete cascade,
  clip_id uuid references clips (id) on delete set null,
  campaign_id text references campaigns (id) on delete set null,
  amount int not null,
  stripe_session_id text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists sales_creator_idx on sales (creator_id);

-- The shop: what coins can be exchanged for.
create table if not exists shop_items (
  id text primary key,
  title text not null,
  subtitle text,
  kind text not null check (kind in ('ticket', 'merch', 'experience', 'cash')),
  price int not null check (price > 0),
  -- null = unlimited
  stock int,
  -- Shown in the shop but not redeemable yet.
  coming_soon boolean not null default false,
  active boolean not null default true,
  sort int not null default 0
);

create table if not exists redemptions (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators (id) on delete cascade,
  item_id text not null references shop_items (id),
  price int not null,
  status text not null default 'pending' check (status in ('pending', 'fulfilled', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists redemptions_creator_idx on redemptions (creator_id);

create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  -- 'ingest': sync one uploaded file to the show and build its proxy. 'render': cut one aftermovie.
  kind text not null check (kind in ('ingest', 'render')),
  clip_id uuid references clips (id) on delete cascade,
  footage_id uuid references footage (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  error text,
  attempts int not null default 0,
  started_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists jobs_queue_idx on jobs (status, created_at);
-- Several ingest jobs can finish at once and each tries to queue the render: only one wins.
create unique index if not exists jobs_render_once on jobs (clip_id) where kind = 'render';

-- Worker: atomically claim the oldest queued job (safe with concurrency > 1).
create or replace function claim_job()
returns setof jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  update jobs
     set status = 'running', started_at = now(), attempts = attempts + 1
   where id = (
     select id from jobs
      where status = 'queued'
         or (status = 'running' and started_at < now() - interval '5 minutes' and attempts < 3)
      order by created_at
      for update skip locked
      limit 1
   )
  returning *;
end;
$$;

-- Coins earned:
--   50 for the first aftermovie, 20 for each one after it (cap 200),
--   1 per 100 views (cap 300 per clip),
--   25 each time your footage appears in another fan's aftermovie (cap 250),
--   500 per ticket sold through the personal link (only when ticket links are on).
-- Levels mirror lib/points.ts.
create or replace function recompute_creator(p_creator uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_view_points int;
  v_clips int;
  v_tickets int;
  v_features int;
  v_points int;
  v_level text;
begin
  select coalesce(sum(least(300, views / 100)), 0), count(*)
    into v_view_points, v_clips
    from clips where creator_id = p_creator and status = 'ready';
  select count(*) into v_tickets from sales where creator_id = p_creator;
  select count(distinct cs.clip_id) into v_features
    from clip_sources cs join clips c on c.id = cs.clip_id
   where cs.creator_id = p_creator and c.creator_id <> p_creator;

  v_points := v_view_points + v_tickets * 500
            + case when v_clips > 0 then 50 + least(200, (v_clips - 1) * 20) else 0 end
            + least(250, v_features * 25);
  v_level := case
    when v_points >= 3000 then 'Platinum'
    when v_points >= 1000 then 'Gold'
    when v_points >= 300 then 'Silver'
    else 'Bronze'
  end;

  update creators set points = v_points, level = v_level where id = p_creator;
end;
$$;

-- Spend coins. Atomic: locks the creator, checks the balance and the stock, then
-- records the redemption. Returns the redemption id, or raises with a short code.
create or replace function redeem_item(p_creator uuid, p_item text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_points int;
  v_spent int;
  v_item shop_items%rowtype;
  v_id uuid;
begin
  select points into v_points from creators where id = p_creator for update;
  if not found then raise exception 'creator_not_found'; end if;

  select * into v_item from shop_items where id = p_item for update;
  if not found or not v_item.active then raise exception 'item_not_found'; end if;
  if v_item.coming_soon then raise exception 'coming_soon'; end if;
  if v_item.stock is not null and v_item.stock <= 0 then raise exception 'out_of_stock'; end if;

  select coalesce(sum(price), 0) into v_spent
    from redemptions where creator_id = p_creator and status <> 'cancelled';
  if v_points - v_spent < v_item.price then raise exception 'not_enough_coins'; end if;

  insert into redemptions (creator_id, item_id, price) values (p_creator, p_item, v_item.price)
  returning id into v_id;
  if v_item.stock is not null then update shop_items set stock = stock - 1 where id = p_item; end if;
  return v_id;
end;
$$;

revoke execute on function redeem_item(uuid, text) from public, anon, authenticated;
revoke execute on function claim_job() from public, anon, authenticated;
revoke execute on function recompute_creator(uuid) from public, anon, authenticated;

create or replace view leaderboard
with (security_invoker = true) as
select
  c.id,
  c.handle,
  c.code,
  c.points,
  c.level,
  (select count(*)::int from sales s where s.creator_id = c.id) as tickets,
  (select count(*)::int from clips k where k.creator_id = c.id and k.status = 'ready') as clips,
  exists (select 1 from clips k where k.creator_id = c.id and k.views_simulated) as has_simulated
from creators c;

-- RLS: the browser can only read public things. All writes, and all access to
-- footage (people's raw phone videos), go through the service role.
alter table events enable row level security;
alter table campaigns enable row level security;
alter table creators enable row level security;
alter table clips enable row level security;
alter table footage enable row level security;
alter table clip_sources enable row level security;
alter table sales enable row level security;
alter table jobs enable row level security;
alter table shop_items enable row level security;
alter table redemptions enable row level security;

drop policy if exists "public read" on events;
drop policy if exists "public read" on campaigns;
drop policy if exists "public read" on creators;
drop policy if exists "public read" on clips;
drop policy if exists "public read" on sales;
create policy "public read" on events for select using (true);
create policy "public read" on campaigns for select using (true);
create policy "public read" on creators for select using (true);
create policy "public read" on clips for select using (true);
create policy "public read" on sales for select using (true);
drop policy if exists "public read" on shop_items;
create policy "public read" on shop_items for select using (true);

-- The creator's secret must never reach the browser through the public API.
revoke select on creators from anon, authenticated;
grant select (id, handle, code, points, level, created_at) on creators to anon, authenticated;

-- The browser never needs the Stripe session id.
revoke select on sales from anon, authenticated;
grant select (id, creator_id, clip_id, campaign_id, amount, created_at) on sales to anon, authenticated;

-- Realtime for the big-screen leaderboard.
do $$
begin
  alter publication supabase_realtime add table sales;
  alter publication supabase_realtime add table creators;
exception when duplicate_object then null;
end $$;

-- Storage.
--   uploads : private. Fans' original files, deleted right after ingest.
--   footage : private. Proxies, master audio, fingerprints. Only the worker reads it.
--   clips   : public. Finished aftermovies, thumbnails, covers.
insert into storage.buckets (id, name, public) values ('uploads', 'uploads', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('footage', 'footage', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('clips', 'clips', true) on conflict (id) do nothing;
