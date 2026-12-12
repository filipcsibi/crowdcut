-- Indexes for the foreign keys the Supabase advisor flagged. They speed up joins
-- and cascading deletes. Safe to re-run.
create index if not exists campaigns_event_idx on campaigns (event_id);
create index if not exists clip_sources_footage_idx on clip_sources (footage_id);
create index if not exists jobs_footage_idx on jobs (footage_id);
create index if not exists redemptions_item_idx on redemptions (item_id);
create index if not exists sales_campaign_idx on sales (campaign_id);
create index if not exists sales_clip_idx on sales (clip_id);
