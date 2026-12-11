/** Tiny synthesized sounds. Nothing to download; starts only after the first tap, as browsers require. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private fry: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private fryHeat = 0;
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

  /** One second of white noise, made once and reused by the fryer and the splash. */
  private noise(): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (!this.noiseBuf) {
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.noiseBuf;
  }

  private fryLevel(): number {
    return 0.018 + 0.035 * this.fryHeat;
  }

  /** The oil's steady hiss under the run. Louder as the heat climbs. */
  sizzle(on: boolean): void {
    const ctx = this.ctx;
    if (on && !this.muted && ctx && !this.fry) {
      const buf = this.noise();
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 3200;
      band.Q.value = 0.7;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(this.fryLevel(), ctx.currentTime + 0.3);
      src.connect(band).connect(gain).connect(ctx.destination);
      src.start();
      this.fry = { src, gain };
    } else if ((!on || this.muted) && ctx && this.fry) {
      const { src, gain } = this.fry;
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      src.stop(ctx.currentTime + 0.4);
      this.fry = null;
    }
  }

  heat(h: number): void {
    if (Math.abs(h - this.fryHeat) < 0.02) return;
    this.fryHeat = h;
    if (this.fry && this.ctx) this.fry.gain.gain.setTargetAtTime(this.fryLevel(), this.ctx.currentTime, 0.2);
  }

  /** A short crackle when the stick breaks the surface. */
  splash(): void {
    const ctx = this.ctx;
    const buf = this.noise();
    if (!ctx || !buf || this.muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(hp).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * 0.8);
    src.stop(t + 0.14);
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
