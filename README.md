# CrowdCut

CrowdCut turns the footage fans film at concerts and festivals into personal multicam
aftermovies. Every aftermovie posted promotes the organiser's next event and sells tickets.

1. The organiser uploads the official recording of the show.
2. A fan uploads what they filmed on their phone.
3. Every recording is placed on the show's timeline **by its sound** (audio fingerprinting).
   The same moment filmed by many people becomes a multicam clip: the fan's own shot, other
   fans' angles and the official cameras, cut on the beat, over the clean master audio.
4. The fan gets a 9:16 aftermovie with a hook, a caption, and a personal ticket link.
5. The fan earns coins: for each aftermovie, for views, and every time their footage appears in
   someone else's aftermovie. Coins are spent in the shop (`/shop`) on tickets, merch and experiences.

Personal ticket links (`/r/[code]` -> Stripe test checkout -> sale attributed to the fan) are
built but **switched off** (`lib/features.ts`). Set `NEXT_PUBLIC_TICKET_LINKS=1` and
`TICKET_LINKS=1` to turn them back on.

## Layout

- `app/` Next.js (App Router) on Vercel. Never touches video.
  - `/` landing · `/campanii` campaigns · `/c/[id]` upload your footage · `/clip/[id]` progress + result
  - `/r/[code]` personal ticket link (Stripe test checkout) · `/me/[code]` profile · `/board` live leaderboard
  - `/org` organiser area: crowd heatmap, footage library with approvals, ticket sellers
- `worker/` separate Node service with ffmpeg. Polls the `jobs` table, concurrency 4.
  - `src/dsp/` FFT, landmark audio fingerprint (sync), beat tracking
  - `src/plan.ts` picks the part of the show, the cuts and the camera for each shot
  - `src/compose.ts` multicam render · `src/jobs.ts` the `ingest` and `render` jobs
  - `src/event.ts` organiser CLI · `src/test/` tests that run with no keys
- `supabase/` schema (`migrations/0001_init.sql`) and seed (`seed.sql`).
- `CROWDCUT_STYLE.md` the visual style guide the site follows.

## Setup

1. `cp .env.example .env.local` and fill in the keys.
2. Supabase SQL editor: run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql`.
3. `npm install && npm --prefix worker install`
4. Organiser, once per show (files stay on your machine, only audio + proxies are uploaded):
   ```
   npm run event -- beach-please-2026 /path/official.mp4 --master [--setlist setlist.json] [--starts-at ISO]
   npm run event -- beach-please-2026 /path/second-camera.mp4 --camera stage-left
   ```
   The master can also be audio only (a soundboard recording).
5. `npm run dev` (app) and `npm run worker` (worker) in two terminals.
6. Stripe: `stripe listen --forward-to localhost:3000/api/stripe/webhook`, put the printed
   `whsec_...` in `STRIPE_WEBHOOK_SECRET`. Test card `4242 4242 4242 4242`.

Without any keys the app runs on static data with a simulated aftermovie, and `/org/demo`
shows the organiser dashboard with made-up, clearly labelled numbers.

## Tests (no keys needed)

```
npm run test:worker
```

- `test:sync` noisy synthetic phone recordings land on the right second of the show; a
  recording from another show is rejected; replayed bars are resolved by capture time.
- `test:multicam` sync -> proxies -> plan -> render, then checks the render's soundtrack is
  exactly the planned part of the show.
- `test:e2e` the worker's whole job flow against a folder on disk instead of Supabase:
  organiser ingest, uploads, consent rules, render queueing, credits, the no-footage and
  unmatched-footage paths.

- `npm --prefix worker run test:scale` a 30 minute show: fingerprint in about 2 s (1.4 MB),
  a match in about 20 ms.
- `npm --prefix worker run test:probe` calibration: hard true clips against a different song
  with the same tempo and drums.

The tests use synthesised music and test-card video. Real phone footage from a real venue
has not been tried yet.

## Deploy

- App: Vercel, same env vars as `.env.local` (not the worker-only ones).
- Worker: `cd worker && fly launch --no-deploy --copy-config && fly secrets set ... && fly deploy`.
- Stripe webhook endpoint: `https://<app>/api/stripe/webhook`, event `checkout.session.completed`.

## Rules this build follows

- **Consent.** A fan's footage is always usable in their own aftermovie. It appears in other
  people's only if the fan ticked the sharing box, the AI shot review did not find it
  unusable, and the organiser has not taken it out. The organiser cannot approve footage the
  fan did not agree to share. Contributors are credited on screen and earn points.
- **Raw uploads are deleted** right after ingest. Proxies live in a private bucket; the
  `footage` table has no public read policy.
- **Views are not tracked.** The dev simulator (`/me/[code]`, dev only or `ENABLE_SIMULATOR=1`)
  flags clips with `views_simulated`, and every such number shows a `SIMULARE` badge.
- **No generated faces or voices.** Aftermovies are edits of real footage. Audio is only
  trimmed: never sped up or pitched.
- **`#ad`** is appended in code to every caption (`worker/src/hooks.ts: finalize`), whatever
  the model returns.
- **Spending coins** needs the secret the browser got when the creator was made: knowing
  someone's public code is not enough. The shop's prizes are placeholders, and cash is listed as
  coming soon with no payout behind it.
- **Stripe** (only with ticket links on) accepts `sk_test_` keys only.
- **The organiser area** is behind one shared key (`ORG_ADMIN_KEY`). Fine for a demo, not for production.
