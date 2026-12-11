// Draws the scene off the page's main thread, so a slow GPU (or software rendering) never
// holds up taps, the HUD or the page itself. The page posts one packed frame at a time and
// waits for "drawn" before posting the next.
import { type Layout } from "./frame";
import { GLScene } from "./render";

export type ToWorker =
  | { type: "init"; canvas: OffscreenCanvas }
  | { type: "resize"; lay: Layout }
  | { type: "draw"; frame: Float32Array };
export type FromWorker = { type: "ready"; software: boolean } | { type: "failed"; message: string } | { type: "drawn" };

let scene: GLScene | null = null;
let lay: Layout | null = null; // a resize can arrive before the scene exists
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);

// Draw on the worker's own animation frames where it has them, so frames never pile up
// faster than the screen (or a slow GPU) takes them.
const raf = (self as unknown as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame?.bind(self);
let pending: Float32Array | null = null;
let scheduled = false;
function drawPending(): void {
  scheduled = false;
  if (!pending) return;
  scene?.draw(pending);
  pending = null;
  post({ type: "drawn" });
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === "init") {
    try {
      scene = new GLScene(m.canvas);
      if (lay) scene.resize(lay);
      post({ type: "ready", software: scene.software });
    } catch (err) {
      post({ type: "failed", message: err instanceof Error ? err.message : String(err) });
    }
  } else if (m.type === "resize") {
    lay = m.lay;
    scene?.resize(m.lay);
  } else if (m.type === "draw") {
    pending = m.frame;
    if (!raf) drawPending();
    else if (!scheduled) {
      scheduled = true;
      raf(drawPending);
    }
  }
};
