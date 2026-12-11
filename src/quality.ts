// Render-resolution control. The whole scene is one fragment shader, so cost
// grows with pixel count. On a slow GPU (or software rendering) frames take
// longer than the loop can catch up on, and the game clock falls behind
// the wall clock. Lowering the render scale keeps the run at real speed.

export const MIN_SCALE = 0.5;
const SLOW_MS = 28; // slower than ~36 fps: drop resolution
const STEP_DOWN = 0.75;

const STALL_MS = 1000; // a gap this long is the page being paused (share sheet, app switch). Shorter gaps can be a slow GPU and must count.

/**
 * Whether a frame should count toward the speed average. Only frames during a run matter: that is
 * when a slow GPU would let the game clock fall behind. Off the run (menu, result, share sheet open)
 * the browser may throttle frames on purpose, and counting those would drop the resolution for nothing.
 */
export function countsTowardSpeed(playing: boolean, hidden: boolean, frameGapMs: number): boolean {
  return playing && !hidden && frameGapMs < STALL_MS;
}

/** Next render scale (device pixels per CSS pixel) given the recent average frame time. Only ever goes down. */
export function nextScale(scale: number, avgFrameMs: number): number {
  if (avgFrameMs <= SLOW_MS || scale <= MIN_SCALE) return scale;
  return Math.max(MIN_SCALE, scale * STEP_DOWN);
}

/** Starting scale: the device ratio, capped at 2. */
export function startScale(devicePixelRatio: number): number {
  return Math.max(MIN_SCALE, Math.min(devicePixelRatio || 1, 2));
}
