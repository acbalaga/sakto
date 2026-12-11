// Draws the scene off the page's main thread, so a slow GPU (or software rendering) never
// holds up taps, the HUD or the page itself. The page posts one packed frame at a time and
// waits for "drawn" before posting the next.
import { type Layout } from "./frame";
import { GLScene } from "./render";

export type ToWorker =
  | { type: "init"; canvas: OffscreenCanvas }
  | { type: "resize"; lay: Layout }
  | { type: "draw"; frame: Float32Array };
export type FromWorker = { type: "ready" } | { type: "failed"; message: string } | { type: "drawn" };

let scene: GLScene | null = null;
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === "init") {
    try {
      scene = new GLScene(m.canvas);
      post({ type: "ready" });
    } catch (err) {
      post({ type: "failed", message: err instanceof Error ? err.message : String(err) });
    }
  } else if (m.type === "resize") {
    scene?.resize(m.lay);
  } else if (m.type === "draw") {
    scene?.draw(m.frame);
    post({ type: "drawn" });
  }
};
