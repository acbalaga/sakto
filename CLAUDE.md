# CLAUDE.md — Sakto (repo: acbalaga/fishball)

A one-thumb portrait browser game for sakto.acbalaga.dev. Static site, deployed by Cloudflare Workers Builds from `main`.

## Layout

- `src/sim.ts`: pure, deterministic game simulation (fixed 1/60 s step). No DOM. All rules live here.
- `src/rng.ts`, `src/daily.ts`: seeded PRNG and the Manila-day seed and number.
- `src/share.ts`: the share text. `src/rank.ts`: vendor rank and the manong's line on the result.
- `src/quality.ts`: render scale that steps down on slow devices.
- `src/render.ts`: one full-screen WebGL2 fragment shader draws the whole scene, one draw call.
- `src/frame.ts`: packs one frame's numbers for the shader. `src/view.ts`: hands the canvas to `src/render.worker.ts` so drawing runs off the main thread, or draws on the page where a browser can't.
- `GATE.md`: Fred's release gate, one line per check with its evidence. Update it after each gate run that changes a result.
- `src/main.ts`: input, loop, HUD, menus. `src/audio.ts`: synthesized sounds.
- `scripts/icon.py`: draws the home-screen icons in `public/` (numpy and Pillow, run by hand).
- `scripts/readme-media.mjs`: plays the game with a bot and records the README clips in `docs/media/` (ffmpeg, run by hand). Re-run it when the look changes.
- `test/`: Vitest for the simulation. `e2e/`: Playwright full run at phone size.

## Rules

- Game logic changes go in `sim.ts` with a test first. Same seed and same taps must give the same run.
- No network calls at runtime, no cookies, no third-party origins (CSP in `public/_headers`).
- Exact dependency versions, lockfile committed. Justify any new package in the PR.
- Copy: English with Filipino terms, funny without being corny. No em dashes in user-facing copy.
- Keep the size budget green (`npm run budget`).
- Fonts in `public/fonts/` are SIL OFL 1.1 cut to Latin. Keep each OFL file next to its font, and add no font without a license that allows bundling.
- Fred merges and deploys. Do not push to `main` directly.
