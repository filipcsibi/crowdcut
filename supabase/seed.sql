-- Demo data: three shows and the campaigns built on them.
-- The shows have no footage until the organiser ingests it:
--   npm run event -- beach-please-2026 /path/to/official.mp4 --master
-- Covers are stock photos from Wikimedia Commons (credits in lib/photos.ts).
insert into events (id, title, subtitle, venue, happened_on, sort) values
  ('beach-please-2026', 'Beach, Please! 2026', 'Main stage', 'Costinești', '2026-07-10', 1),
  ('global-live', 'Global Records Live', 'Showcase', 'București', '2026-10-03', 2),
  ('hackstage', 'Hackstage 2026', 'Hackathon', null, '2026-12-12', 3)
on conflict (id) do update set
  title = excluded.title, subtitle = excluded.subtitle, venue = excluded.venue,
  happened_on = excluded.happened_on, sort = excluded.sort;

insert into campaigns
  (id, event_id, title, subtitle, theme, cover_url, reward_copy, ticket_name, ticket_description, ticket_price_bani, sort)
values
  ('beach-please-2027', 'beach-please-2026', 'Beach, Please! 2027', 'Aftermovie-ul tău din 2026', 'aftermovie',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_02.jpg/960px-Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_02.jpg', 'Backstage pentru top 3',
   'Beach, Please! 2027 · General Access', 'Abonament 5 zile · Costinești', 59900, 1),
  ('artisti', 'global-live', 'Artiști live', 'Momentele tale cu artistul preferat', 'aftermovie',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/DSC_6203_Concert_night_through_phone_screens_-_capturing_the_moment_one_photo_at_a_time.jpg/960px-DSC_6203_Concert_night_through_phone_screens_-_capturing_the_moment_one_photo_at_a_time.jpg', 'Merch semnat',
   'Global Records Live · Acces general', 'O seară · București', 14900, 2),
  ('hackstage', 'hackstage', 'Hackstage', 'Demo live: filmezi acum, primești clipul', 'aftermovie',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_01.jpg/960px-Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_01.jpg', 'Demo live',
   'Hackstage · Acces general', 'Ediția următoare', 9900, 3)
on conflict (id) do update set
  event_id = excluded.event_id, title = excluded.title, subtitle = excluded.subtitle, theme = excluded.theme,
  cover_url = excluded.cover_url, reward_copy = excluded.reward_copy, ticket_name = excluded.ticket_name,
  ticket_description = excluded.ticket_description, ticket_price_bani = excluded.ticket_price_bani, sort = excluded.sort;

-- Shop. Prizes are placeholders for the demo: the organiser decides the real ones.
insert into shop_items (id, title, subtitle, kind, price, stock, coming_soon, sort) values
  ('sticker-pack', 'Pachet de stickere', 'Merch oficial', 'merch', 150, null, false, 1),
  ('tricou', 'Tricou oficial', 'Merch oficial · mărimea o alegi la ridicare', 'merch', 600, 50, false, 2),
  ('soundcheck', 'Acces la soundcheck', 'Experiență · locuri limitate', 'experience', 1200, 10, false, 3),
  ('bilet-o-zi', 'Bilet de o zi', 'Beach, Please! 2027', 'ticket', 2000, 20, false, 4),
  ('abonament', 'Abonament General Access', 'Beach, Please! 2027 · 5 zile', 'ticket', 6000, 5, false, 5),
  ('backstage', 'Backstage', 'Experiență · un singur loc', 'experience', 9000, 1, false, 6),
  ('cash', 'Cash în cont', 'Schimbi monedele pe bani', 'cash', 5000, null, true, 7)
on conflict (id) do update set
  title = excluded.title, subtitle = excluded.subtitle, kind = excluded.kind,
  price = excluded.price, coming_soon = excluded.coming_soon, sort = excluded.sort;
