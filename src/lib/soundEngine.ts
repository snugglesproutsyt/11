class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicInterval: number | null = null;
  private masterGain: GainNode | null = null;
  private stepIndex = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.25;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(volume: number, muted: boolean) {
    if (!this.masterGain || !this.ctx) return;
    const target = muted ? 0 : Math.max(0, Math.min(1, volume / 100)) * 0.35;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  public playTone(freq = 520, duration = 0.14, type: OscillatorType = "sine", gainVal = 0.18) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(gainVal, ctx.currentTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  public playShutter() {
    this.playTone(900, 0.04, "triangle", 0.22);
    setTimeout(() => this.playTone(420, 0.06, "triangle", 0.16), 35);
  }

  public playTimerDone() {
    [659.25, 783.99, 1046.5].forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, 0.3, "sine", 0.24), idx * 180);
    });
  }

  public startMusic(baseFreq: number, bpm: number, volume: number, muted: boolean) {
    this.stopMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.setVolume(volume, muted);

    const scale = [1, 1.125, 1.25, 1.5, 1.667, 2];
    const intervalMs = Math.max(220, Math.round((60 / bpm) * 500));

    const playNote = () => {
      const ratio = scale[this.stepIndex % scale.length];
      this.stepIndex += 1;
      this.playTone(baseFreq * ratio, 0.45, "triangle", 0.15);
    };

    playNote();
    this.musicInterval = window.setInterval(playNote, intervalMs);
  }

  public stopMusic() {
    if (this.musicInterval !== null) {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }
}

export const soundEngine = new SoundEngine();

export function triggerHaptic(ms = 20) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration environments
    }
  }
}
