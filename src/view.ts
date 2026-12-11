// The page's handle on the scene. Where the browser can hand a canvas to a worker
// (OffscreenCanvas with WebGL2), the shader compiles and draws there; otherwise it falls
// back to drawing on the page, as before. Either way the page calls the same four things.
import { FRAME_FLOATS, layout, packFrame, toCss, type Layout } from "./frame";
import type { Game } from "./sim";
import type { FromWorker, ToWorker } from "./render.worker";

type Scene = { resize(lay: Layout): void; draw(f: Float32Array): void };

export class View {
  lay: Layout = { scale: 1, originX: 0, originY: 0, width: 1, height: 1 };
  festive = false;
  /** Called after each frame reaches the screen side, with the time since the one before. */
  onFrame: (gapMs: number) => void = () => {};
  /** Called once if no way of drawing works. */
  onFail: () => void = () => {};
  /** "worker", "page", or "none" while starting up. */
  where: "worker" | "page" | "none" = "none";

  private frame = new Float32Array(FRAME_FLOATS);
  private worker: Worker | null = null;
  private scene: Scene | null = null;
  private busy = true; // until the scene is ready
  private lastFrame = 0;

  constructor(private canvas: HTMLCanvasElement) {
    if (typeof canvas.transferControlToOffscreen === "function" && typeof Worker === "function") {
      try {
        const w = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" });
        const off = canvas.transferControlToOffscreen();
        w.onmessage = (e: MessageEvent<FromWorker>) => this.fromWorker(e.data);
        w.onerror = () => this.toPage();
        this.worker = w;
        this.send({ type: "init", canvas: off }, [off]);
        return;
      } catch {
        this.worker = null;
      }
    }
    this.toPage();
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.lay = layout(cssW, cssH, dpr);
    if (this.worker) this.send({ type: "resize", lay: this.lay });
    else this.scene?.resize(this.lay);
  }

  toCss(x: number, y: number, dpr: number): { left: number; top: number } {
    return toCss(this.lay, x, y, dpr);
  }

  /** Draw now if the last frame is done; otherwise skip this one. */
  draw(game: Game, time: number, glow: number, ripple: readonly [number, number, number], splash: number): void {
    if (this.busy) return;
    packFrame(this.frame, game, time, glow, ripple, splash, this.festive);
    if (this.worker) {
      this.busy = true;
      this.send({ type: "draw", frame: this.frame.slice() });
    } else if (this.scene) {
      this.scene.draw(this.frame);
      this.drawn();
    }
  }

  private send(m: ToWorker, transfer: Transferable[] = []): void {
    this.worker!.postMessage(m, transfer);
  }

  private fromWorker(m: FromWorker): void {
    if (m.type === "ready") {
      this.where = "worker";
      this.busy = false;
    } else if (m.type === "drawn") {
      this.busy = false;
      this.drawn();
    } else {
      this.toPage();
    }
  }

  private drawn(): void {
    const now = performance.now();
    if (this.lastFrame) this.onFrame(now - this.lastFrame);
    this.lastFrame = now;
  }

  /** Draw on the page. The worker's canvas can't be taken back, so a fresh one takes its place. */
  private toPage(): void {
    if (this.where === "page") return;
    this.worker?.terminate();
    if (this.worker) {
      const fresh = this.canvas.cloneNode() as HTMLCanvasElement;
      this.canvas.replaceWith(fresh);
      this.canvas = fresh;
      this.worker = null;
    }
    this.where = "page";
    this.busy = true;
    import("./render").then(
      ({ GLScene }) => {
        try {
          this.scene = new GLScene(this.canvas);
          this.scene.resize(this.lay);
          this.busy = false;
        } catch {
          this.onFail();
        }
      },
      () => this.onFail(),
    );
  }
}
