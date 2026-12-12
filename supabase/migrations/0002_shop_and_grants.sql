-- Brings a database created from an earlier 0001 up to date (coins, shop, crowd
-- count) and grants the API roles what they need. Every statement is safe to
-- re-run, and on a database created from the current 0001 it changes nothing
-- except the grants.

-- ---- Columns added after the first version --------------------------------
alter table creators add column if not exists secret uuid not null default gen_random_uuid();
alter table clips add column if not exists crowd_count int;

-- ---- Shop ------------------------------------------------------------------
create table if not exists shop_items (
  id text primary key,
  title text not null,
  subtitle text,
  kind text not null check (kind in ('ticket', 'merch', 'experience', 'cash')),
  price int not null check (price > 0),
  stock int,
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

-- ---- Functions (current versions) -------------------------------------------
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

-- A view cannot gain a column in the middle with "create or replace": rebuild it.
drop view if exists leaderboard;
create view leaderboard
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

-- ---- Row level security ------------------------------------------------------
alter table shop_items enable row level security;
alter table redemptions enable row level security;
drop policy if exists "public read" on shop_items;
create policy "public read" on shop_items for select using (true);

-- ---- Grants --------------------------------------------------------------------
-- New Supabase projects do not hand table privileges to the API roles on their
-- own, so they are spelled out here.
grant usage on schema public to anon, authenticated, service_role;

-- The server (service role key: API routes and the worker) can do everything.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on function claim_job() from public, anon, authenticated;
revoke execute on function recompute_creator(uuid) from public, anon, authenticated;
revoke execute on function redeem_item(uuid, text) from public, anon, authenticated;
grant execute on function claim_job() to service_role;
grant execute on function recompute_creator(uuid) to service_role;
grant execute on function redeem_item(uuid, text) to service_role;

-- The browser (anon key) can only read public things, and only what RLS allows.
-- Not granted at all: footage, clip_sources, jobs, redemptions.
grant select on events, campaigns, clips, shop_items, leaderboard to anon, authenticated;
-- creators: everything except the secret. sales: everything except the Stripe session id.
revoke select on creators from anon, authenticated;
grant select (id, handle, code, points, level, created_at) on creators to anon, authenticated;
revoke select on sales from anon, authenticated;
grant select (id, creator_id, clip_id, campaign_id, amount, created_at) on sales to anon, authenticated;
