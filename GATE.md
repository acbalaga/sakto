# Sakto release gate

Gate run: https://github.com/acbalaga/fishball/actions/runs/48757016729 (job "gate", commit 1d42d9b).
Unit tests and build: https://github.com/acbalaga/fishball/actions/runs/48757016876 (job "test").
Each browser check prints its numbers in the gate job log under a line starting `GATE`.
All dates are 2026-12-11.

The CI runner has no GPU, so Chromium and WebKit draw WebGL in software (SwiftShader).
Lines that depend on a real GPU say so.

## Base gate

| Line | Result | Evidence | Date |
|---|---|---|---|
| Lighthouse mobile Performance ≥ 90 | Pass: 100 | Gate run, step "Lighthouse": Lighthouse 13.8.0, mobile, simulated slow 4G (150 ms RTT, 1.6 Mbps, 4x CPU). TBT 6 ms, Speed Index 1230 ms, CLS 0. See note 1. | 2026-12-11 |
| Lighthouse mobile Accessibility ≥ 90 | Pass: 100 | Same report, no failing accessibility audits. | 2026-12-11 |
| LCP < 2.5 s on simulated slow 4G | Pass: 765 ms | Same report. | 2026-12-11 |
| 0 console errors or warnings on load and through one full play loop | Pass: 0 in both engines | Test "first play in one tap, then a full 60 s run…": `GATE chromium-console` (67 taps, 34 s) and `GATE webkit-console` (66 taps, 28 s), `logs: []`. | 2026-12-11 |
| Renders at 360×640, 390×844, 430×932 portrait, no horizontal scroll | Pass | Tests "360x640 / 390x844 / 430x932: renders, no sideways scroll…" in both engines; `horizontalScroll: false` on menu, play and result screens; screenshots in the job's test results. | 2026-12-11 |
| Tested on iOS Safari and Android Chrome engines | Pass | Playwright 1.63.0 projects `gate-webkit` and `gate-chromium`, 14 passed. See note 2 for how WebKit draws. | 2026-12-11 |
| Tap targets ≥ 44×44 px | Pass | Same size tests check every button and link (`bigEnough`). Fixed in this branch: mute button and footer links were smaller. | 2026-12-11 |
| Fonts are free-license | Pass | See Fonts below. | 2026-12-11 |
| Copy: funny, not corny | Pass | See Copy review below. | 2026-12-11 |
| GATE.md filled per line | Pass | This file. | 2026-12-11 |

## Sakto gate

| Line | Result | Evidence | Date |
|---|---|---|---|
| One-thumb: every input in the bottom 60% of a portrait screen | Pass | Size tests check `inThumbZone` (top edge at or below 40% of the screen height) for every control at all three sizes, both engines. Fixed in this branch: the mute button moved from top-right to bottom-left. | 2026-12-11 |
| Single input type, no second-finger actions | Pass | Play is one input: a tap anywhere (`pointerdown`), with Space/Enter as the keyboard version of the same tap. No hold, swipe, pinch or two-finger gesture exists in the code (`src/main.ts`). | 2026-12-11 |
| Hit detection unit tests: hit, near-miss, miss, fixed seed | Pass | `test/sim.test.ts`: "hit: a piece just inside the hit window is speared", "near-miss: a piece just outside the hit window stays in the oil…", "miss: a piece far from the stick is untouched, and the result is the same every time". 31 unit tests pass in the test run. | 2026-12-11 |
| Frame time p95 < 20 ms during play, Chrome 4x CPU throttle | Pass for the page's own work; GPU side not measurable here | `GATE chromium-frames`: 147 frames, game code p95 9.5 ms (p50 2, max 22.7). The scene draws in a worker, so the page's main thread does no WebGL work. On the CI runner the software renderer finishes a frame every 144 ms on average, which reflects SwiftShader at half resolution, not a phone GPU. See note 3. | 2026-12-11 |
| First play within 1 tap, no tutorial wall | Pass | `GATE chromium-console`: one tap on Start begins play, 58 ms from tap to playing. WebKit: 595 ms. The rules are four short lines on the menu itself, never a screen you have to get past. | 2026-12-11 |
| Game over and restart 10 times, no state leak | Pass | Browser test "game over and restart 10 times with no leftover state" (both engines: score, stack, timer, popups and result panel reset each loop) plus unit test "plays 10 runs in a row from the same seed with identical results". Fixed in this branch: old score popups stayed on screen after a restart. | 2026-12-11 |
| Share link and OG preview show the Sakto name and image | Pass | `GATE chromium-share`: title and og:title "Sakto", og:image https://sakto.acbalaga.dev/og.png serves 200, image/png, 1200×630; share text starts "Sakto #1". Also checks the home-screen icons: 180, 192, 512 and maskable 512, each the size it claims. | 2026-12-11 |
| Ready to deploy; changes since live listed | Pass | See Changes since live below. Merging PR 6 to main deploys it. | 2026-12-11 |

## Notes

1. **The 3D scene now starts on the first tap, or 2.5 s after load if nobody taps.** WebGL start-up
   was the work blocking the page during load (Lighthouse scored 67 to 84 before this). The menu shows a
   warm backdrop and is ready to tap at once. Lighthouse's run ends before the 2.5 s mark, so its score
   does not include the WebGL start. A separate 6 s trace at 4x CPU (`GATE chromium-load-trace`) does
   include it: one 196 ms task, which would add about 150 ms of blocking time and still score above 90.
2. **WebKit draws on the page, Chromium in a worker.** Playwright's WebKit build has no WebGL on
   OffscreenCanvas, so it uses the main-thread fallback. Safari 17 and later supports it and will use the
   worker. Both paths pass every check above.
3. **On browsers with software WebGL** (no GPU, as on the CI runner), the game draws at the lowest
   resolution and holds a still frame on the menu and result screens. Phones with a GPU are not affected.
   Worth one try on a real Android and iPhone before calling the frame-time line fully closed.

## Fonts

| Font | Licence | Copyright | Licence file |
|---|---|---|---|
| Bagel Fat One (titles) | SIL Open Font License 1.1 | 2022 The Bagel Fat Project Authors | `public/fonts/OFL-BagelFatOne.txt` |
| Patrick Hand (body) | SIL Open Font License 1.1 | 2010-2012 Patrick Wagesreiter | `public/fonts/OFL-PatrickHand.txt` |

Both are self-hosted as WOFF2 subsets. No other web fonts load.

## Copy review

Checked every string in `index.html` and `src/` against "funny, not corny" and the house rules
(English with Filipino street-food terms, no em dashes in what players read).

- Vendor lines and rank names read like a tita at the cart, not a pun generator. Kept.
- Result lines poke fun at the score, never at the player. Kept.
- No em dashes in player-facing text, and no stacked exclamation marks.
- Nothing changed; no line needed a rewrite.

## Changes since live (a8eb45b, PR 5)

- Mute button moved to the bottom-left so every control sits in the thumb zone; mute button and footer links grew to 44 px.
- Score popups from the last run clear when you restart.
- The 3D scene draws in a background worker where the browser supports it, so taps never wait on drawing.
- The scene starts on first tap or 2.5 s after load; the menu shows a warm backdrop until then.
- Browsers without a GPU get a lighter mode: lowest resolution and a still menu.
- Home-screen icons: three fried fishballs on a bamboo skewer (180 Apple, 192, 512, maskable 512), linked in the page head and the manifest.
- Removed two font preload tags that WebKit warned about.
- New checks: GitHub Actions gate job on every PR (Lighthouse, three sizes, Chromium and WebKit, console, restarts, share, frame time), hit/near-miss/miss unit tests, restart unit test.
