# Sakto

A one-thumb street-food game. Fishballs drift through a pan of hot oil and cook as they go: raw, then golden, then burnt. Tap to stab the stick straight down and spear five golden ones per stick. Sixty seconds, one oil per day, and a share line for the group chat.

- **Live (once deployed):** https://sakto.acbalaga.dev
- Part of [acbalaga.dev](https://acbalaga.dev), fun builds made with AI.

## How it plays

- Tap anywhere (or Space) to stab. The stick spears every ball in its column, shallowest first, up to five.
- Five on the stick is served. All five golden pays 50 × your streak, and the streak grows. Any raw or burnt piece pays 10 per golden piece and resets the streak.
- A stab that hits nothing costs a second.
- Now and then a kwek-kwek (battered quail egg) drops in. Each golden one on a clean stick pays 40 extra.
- Kikiam (long bean-curd rolls) show up after the first couple of seconds. They are wide, so easy to hit, but they cook about a third faster. Each golden one on a clean stick pays 25 extra.
- The oil heats up over the run: balls move faster and stay golden for less time.
- The result gives you a vendor rank (Stick holder up to Barangay legend) and a line from the manong.
- The cart is lit by a string of bulbs. From September 1 to January 6 (the ber months through Three Kings) they turn red, green and gold; the rest of the year they are plain warm white.
- Everyone in the Philippines plays the same oil each day (Manila calendar day). The first run of the day is your score; later runs are just for fun and leave that score alone.

Share line example:

```
Sakto #12 · 340 · Weekend vendor
🍢🍢🔥🍢🍢⚪🍢
Best streak ×3
```

🍢 clean stick, 🔥 had a burnt piece, ⚪ had a raw piece.

## Develop

Node 22.12 or later.

```
npm ci
npm run dev        # Vite dev server on your network, open it on your phone
npm test           # game logic: schedule, stabbing, scoring, daily seed, share line
npm run typecheck
npm run build      # static site in dist/
npm run budget     # size budget
npm run e2e        # one full run in a phone-sized Chromium
```

## Deploy on Cloudflare (Workers Builds)

The game is a static site served by a Worker with static assets. There is no server code, no database and no secrets.

1. In the Cloudflare dashboard, go to **Workers & Pages**, then **Create**, then **Import a repository**.
2. Pick GitHub, authorize the Cloudflare app for `acbalaga/fishball` if asked, and select the repo.
3. Build settings:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Root directory: `/`
   - Production branch: `main`
4. Save and deploy. The Worker name comes from `wrangler.jsonc` (`sakto`).
5. The first deploy attaches `sakto.acbalaga.dev` as a custom domain (it is in `wrangler.jsonc` under `routes`). `acbalaga.dev` has to be a zone in the same Cloudflare account. To test on the `*.workers.dev` address first, delete the `routes` entry before the first deploy and add it back later.
6. With `preview_urls` on, every branch pushed after that gets its own preview address, shown on the pull request's Cloudflare check.

Response headers (CSP and caching) live in `public/_headers`.

## Before it goes public

Checked on 2026-12-11 (security, design and copy review):

- No server code, secrets, cookies, analytics or third-party requests. `npm audit` finds 0 known flaws. No source maps ship.
- Headers in `public/_headers`: strict CSP, HSTS, no framing, no sniffing, no camera, mic or location.
- Unknown paths return 404, not the game.
- Share card image at `/og.png` (1200 x 630) for link previews.
- Respects reduced-motion settings; pinch-zoom is no longer blocked by the page.

Left for you after deploy:

- Open https://sakto.acbalaga.dev on your phone and play one full run.
- Paste the link in a chat to check the preview card shows.
- Check the response headers once (for example with securityheaders.com).

## Fonts

Both are under the SIL Open Font License 1.1, which allows use, bundling and changes, free of charge. The license files ship next to them in `public/fonts/`. They were cut down to Latin characters to keep them small; under the OFL a cut copy is a modified version, so it must stay under the OFL and the license files must stay with it.

- Bagel Fat One (headings, numbers, buttons): Copyright 2022 The Bagel Fat Project Authors.
- Patrick Hand (the vendor's lines and small notes): Copyright 2010-2012 Patrick Wagesreiter.

## Privacy

No accounts, no cookies, no analytics, no network calls after load. Today's score is kept only in the player's own browser (localStorage). The share line holds the day number, score and stick emojis, nothing else.
