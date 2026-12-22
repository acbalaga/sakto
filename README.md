<p align="center">
  <a href="https://sakto.acbalaga.dev"><img src="public/og.png" alt="Sakto. Spear five golden fishballs per stick before the oil gets too hot. A daily one-thumb game." width="720"></a>
</p>

<p align="center">
  <b><a href="https://sakto.acbalaga.dev">Play it at sakto.acbalaga.dev</a></b><br>
  Best on a phone, one thumb. No install, no account.
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/play-still.webp">
    <img src="docs/media/play.webp" alt="Sakto being played: a bamboo stick stabs down through hot oil, picks up golden fishballs and kikiam, and serves a full stick for points" width="300">
  </picture>
</p>

<p align="center"><a href="docs/media/full-run.mp4">Watch a full 60-second run (MP4, no sound)</a></p>

Sakto is Filipino for "just right". It is a street-food game: fishballs drift through a pan of hot oil and cook as they go. Tap to stab the stick straight down and spear five golden ones. Sixty seconds, one oil per day, and a share line for the group chat.

## How it plays

<img src="docs/media/doneness.webp" alt="Three rows of pieces in the oil: fishball, kwek-kwek and kikiam. Each is shown raw on the left, golden in the middle and burnt on the right." width="420">

Left to right: raw, golden, burnt. Top to bottom: fishball, kwek-kwek, kikiam. You want the middle column.

- **Tap anywhere** (or press Space) to stab. The stick spears every piece in its column, shallowest first, up to five.
- **Five on the stick is served.** All golden pays 50 × your streak, and the streak grows. Any raw or burnt piece drops it to 10 per golden piece and resets the streak.
- **A stab that hits nothing** costs a second.
- **The oil heats up.** Pieces move faster and stay golden for less time.

| Piece | What it is | On a clean stick |
|---|---|---|
| Fishball | The regular order | Part of the 50 × streak |
| Kwek-kwek | Quail egg in orange batter, now and then | +40 each |
| Kikiam | Bean-curd roll. Wide, so easy to hit, but cooks about a third faster | +25 each |

Everyone plays the same oil each day (Manila calendar day). Your first run is the one that counts. Later runs are just for fun.

| Menu | Mid-run | Result |
|---|---|---|
| <img src="docs/media/menu.webp" alt="Menu with the rules in four lines and a Start button" width="230"> | <img src="docs/media/play-still.webp" alt="A full stick of golden pieces being served" width="230"> | <img src="docs/media/result.webp" alt="Result card: 2890 points, Barangay legend, and a line from the manong" width="230"> |

The result gives you a vendor rank, from Stick holder up to Barangay legend, and a line from the manong. The share text looks like this:

```
Sakto #12 · 340 · Weekend vendor
🍢🍢🔥🍢🍢⚪🍢
Best streak ×3
```

🍢 clean stick, 🔥 had a burnt piece, ⚪ had a raw piece.

The bulbs on the cart turn red, green and gold from September 1 to January 6, because that is how long Christmas is here. The rest of the year they are plain warm white.

## How it is built

TypeScript and WebGL2, with no runtime dependencies. The oil, steam, bulbs and every fishball are drawn by one fragment shader in one draw call.

```mermaid
flowchart LR
  day["Manila date"] --> seed["Seed<br>daily.ts, rng.ts"]
  seed --> sim["Game rules, 60 steps a second<br>sim.ts"]
  tap["Tap"] --> sim
  sim --> pack["One frame of numbers<br>frame.ts"]
  pack --> gl["Shader, off the main thread<br>render.worker.ts"]
  sim --> ui["Score, popups, sound<br>main.ts, audio.ts"]
```

- **Same seed and same taps give the same run.** All rules live in `src/sim.ts`, with no DOM, so they are tested without a browser.
- **Drawing never holds up a tap.** The scene draws in a worker where the browser allows it, and drops resolution on slow phones.
- **Sounds are synthesized** in `src/audio.ts`. There are no audio files.
- **There is a size budget** of 500 KB in total and 60 KB of gzipped JavaScript. CI fails if the build goes over.
- **There is a release gate.** [GATE.md](GATE.md) lists each check with its evidence.

## Develop

Node 22.12 or later.

```bash
npm ci
npm run dev        # dev server, also reachable from your phone on the same Wi-Fi
npm test           # game rules, daily seed, ranks, share line
npm run typecheck
npm run build      # static site in dist/
npm run budget     # size budget, after a build
npm run e2e        # one full run in a phone-sized Chromium, after a build
```

The pictures and clips here come from the real game, played by a small bot (which is why it scores 2890). `node scripts/readme-media.mjs` records them again. It needs ffmpeg.

## Deploy your own

The build is a static site. `wrangler.jsonc` serves it from Cloudflare as a Worker with static assets and no server code.

1. In `wrangler.jsonc`, change `name`, and delete `routes` or point it at a domain in your own Cloudflare account.
2. Replace `sakto.acbalaga.dev` in `index.html` so link previews show your address.
3. In the Cloudflare dashboard, import the repository under **Workers & Pages** with build command `npm run build` and deploy command `npx wrangler@4.176.2 deploy`. Wrangler needs Node 22.19 or later.

Keep the version in the deploy command. Without it, every deploy runs whatever Wrangler was published last, with access to your Cloudflare account.

## Privacy and security

- No accounts, cookies, analytics or third-party requests.
- Today's score stays in your own browser (localStorage). The share text holds the day number, score, rank, stick emojis, best streak and the game's address.
- `public/_headers` sets a strict Content Security Policy (own origin only), HSTS, and no framing, camera, microphone or location.
- Scores are counted in the browser, so they can be faked. That is fine for a group chat, and it is why there is no leaderboard.

## License

The code is under the [MIT License](LICENSE). The two fonts are not. Both are under the SIL Open Font License 1.1 and cut down to Latin characters. The license files sit next to them in `public/fonts/` and must stay there.

- Bagel Fat One (headings, numbers, buttons): Copyright 2022 The Bagel Fat Project Authors.
- Patrick Hand (the manong's lines and small notes): Copyright 2010-2012 Patrick Wagesreiter.

---

Part of [acbalaga.dev](https://acbalaga.dev), fun builds made with AI.
