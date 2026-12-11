// Render-resolution control. The whole scene is one fragment shader, so cost
// grows with pixel count. On a slow GPU (or software rendering) frames take
// longer than the loop can catch up on, and the game clock falls behind
// the wall clock. Lowering the render scale keeps the run at real speed.

export const MIN_SCALE = 0.5;
const SLOW_MS = 28; // slower than ~36 fps: drop resolution
const STEP_DOWN = 0.75;

const GAP_CAP_MS = 1000; // one very long frame counts as this, so a single hitch can't swamp the average

/**
 * Running average of frame time during a run. Only frames while a run is on screen and visible are
 * fed in: that is when a slow GPU lets the game clock fall behind. Off the run (menu, result, share
 * sheet open) the browser may slow frames on purpose, and counting those would drop resolution for nothing.
 */
export class SpeedMeter {
  avg = 16.7;
  private frames = 0;
  private elapsed = 0;
  private skipNext = true;

  /** Forget the average. The next frame is skipped, since its gap includes whatever paused the page. */
  reset(): void {
    this.avg = 16.7;
    this.frames = 0;
    this.elapsed = 0;
    this.skipNext = true;
  }

  /** Feed one frame gap. True when it's time to look at the scale again: every 20 frames, or every half second on a slow device. */
  sample(gapMs: number): boolean {
    if (this.skipNext) {
      this.skipNext = false;
      return false;
    }
    const gap = Math.min(gapMs, GAP_CAP_MS);
    this.avg += (gap - this.avg) * 0.1;
    this.frames++;
    this.elapsed += gap;
    if (this.frames >= 20 || (this.frames >= 2 && this.elapsed >= 500)) {
      this.frames = 0;
      this.elapsed = 0;
      return true;
    }
    return false;
  }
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
