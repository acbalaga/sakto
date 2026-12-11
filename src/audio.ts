/** Tiny synthesized sounds. Nothing to download; starts only after the first tap, as browsers require. */
export class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      this.ctx = null;
    }
  }

  private tone(freq: number, to: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  pop(good: boolean): void {
    this.tone(good ? 520 : 300, good ? 260 : 140, 0.09, "sine", 0.22);
  }
  whiff(): void {
    this.tone(160, 70, 0.14, "triangle", 0.18);
  }
  clean(streak: number): void {
    const base = 660 * Math.pow(1.06, Math.min(streak, 8));
    this.tone(base, base, 0.12, "triangle", 0.16);
    this.tone(base * 1.5, base * 1.5, 0.18, "triangle", 0.14, 0.08);
  }
  messy(): void {
    this.tone(220, 180, 0.2, "square", 0.05);
  }
  end(): void {
    this.tone(523, 523, 0.15, "triangle", 0.15);
    this.tone(392, 392, 0.3, "triangle", 0.15, 0.14);
  }
}
