/**
 * What one frame of the scene needs, packed into a flat Float32Array so it can be posted to the
 * render worker cheaply. Pure: no DOM, no WebGL.
 */
import { type Game, PIECE_GAP, STICK_X, WORLD_H, WORLD_W, type Kind } from "./sim";

/** The kind rides in the integer part of each piece's seed: 0 fishball, 2 kwek-kwek, 4 kikiam. */
const KIND_CODE: Record<Kind, number> = { fishball: 0, kwek: 2, kikiam: 4 };

export const MAX_BALLS = 24;
export const MAX_STACK = 5;

// Offsets into a packed frame.
export const F_TIME = 0;
export const F_HEAT = 1;
export const F_TIP = 2;
export const F_GLOW = 3;
export const F_RIPPLE = 4; // 3 floats
export const F_SPLASH = 7;
export const F_FESTIVE = 8;
export const F_BALL_COUNT = 9;
export const F_STACK_COUNT = 10;
export const F_BALLS = 11; // MAX_BALLS * 4
export const F_BALL_SEEDS = F_BALLS + MAX_BALLS * 4;
export const F_STACK = F_BALL_SEEDS + MAX_BALLS; // MAX_STACK * 4
export const F_STACK_SEEDS = F_STACK + MAX_STACK * 4;
export const FRAME_FLOATS = F_STACK_SEEDS + MAX_STACK;

export interface Layout {
  scale: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/** Fit the 9×16 world: full width on phones, full height on wide screens, bottom aligned. */
export function layout(cssW: number, cssH: number, dpr: number): Layout {
  const width = Math.round(cssW * dpr);
  const height = Math.round(cssH * dpr);
  const scale = Math.min(width / WORLD_W, height / WORLD_H);
  return { scale, originX: (width - WORLD_W * scale) / 2, originY: 0, width, height };
}

/** World point to CSS pixels from the top left, for placing HTML popups. */
export function toCss(l: Layout, x: number, y: number, dpr: number): { left: number; top: number } {
  return { left: (l.originX + x * l.scale) / dpr, top: (l.height - (l.originY + y * l.scale)) / dpr };
}

/** Write one frame into `out` (FRAME_FLOATS long). */
export function packFrame(
  out: Float32Array,
  game: Game,
  time: number,
  glow: number,
  ripple: readonly [number, number, number],
  splash: number,
  festive: boolean,
): Float32Array {
  out[F_TIME] = time;
  out[F_HEAT] = game.heat;
  out[F_TIP] = game.tip;
  out[F_GLOW] = glow;
  out.set(ripple, F_RIPPLE);
  out[F_SPLASH] = splash;
  out[F_FESTIVE] = festive ? 1 : 0;
  const n = Math.min(MAX_BALLS, game.balls.length);
  for (let i = 0; i < n; i++) {
    const b = game.balls[i]!;
    out.set([b.x, b.y, b.r, b.k], F_BALLS + i * 4);
    out[F_BALL_SEEDS + i] = ((b.id * 0.6180339) % 1) + KIND_CODE[b.kind];
  }
  const m = Math.min(MAX_STACK, game.stack.length);
  // Last speared sits lowest, just above the tip. A bigger piece pushes the ones above it up.
  let y = game.tip + 0.55;
  for (let i = m - 1; i >= 0; i--) {
    const piece = game.stack[i]!;
    const below = game.stack[i + 1];
    if (i < m - 1 && below) y += Math.max(PIECE_GAP, (piece.r + below.r) * 0.95);
    else if (piece.kind === "kwek") y += piece.r - 0.55;
    out.set([STICK_X, y, piece.r, piece.k], F_STACK + i * 4);
    out[F_STACK_SEEDS + i] = ((i * 1.7 + 0.3) % 1) + KIND_CODE[piece.kind];
  }
  out[F_BALL_COUNT] = n;
  out[F_STACK_COUNT] = m;
  return out;
}
