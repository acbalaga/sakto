// Render-resolution control. The whole scene is one fragment shader, so cost
// grows with pixel count. On a slow GPU (or software rendering) frames take
// longer than the 0.1 s step cap in the loop, and the game clock falls behind
// the wall clock. Lowering the render scale keeps the run at real speed.

export const MIN_SCALE = 0.5;
const SLOW_MS = 28; // slower than ~36 fps: drop resolution
const STEP_DOWN = 0.75;

/** Next render scale (device pixels per CSS pixel) given the recent average frame time. Only ever goes down. */
export function nextScale(scale: number, avgFrameMs: number): number {
  if (avgFrameMs <= SLOW_MS || scale <= MIN_SCALE) return scale;
  return Math.max(MIN_SCALE, scale * STEP_DOWN);
}

/** Starting scale: the device ratio, capped at 2. */
export function startScale(devicePixelRatio: number): number {
  return Math.max(MIN_SCALE, Math.min(devicePixelRatio || 1, 2));
}
