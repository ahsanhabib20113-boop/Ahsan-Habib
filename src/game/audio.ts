class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(value: boolean) {
    this.enabled = value;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock() {
    try {
      this.ensureContext();
    } catch {
      // Never block UI interactions if AudioContext is restricted
    }
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.08,
    delay = 0
  ) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio failures silently so gameplay never breaks
    }
  }

  public jump() {
    this.playTone(250, 520, 0.09, 'square', 0.065);
  }

  public bounce() {
    this.playTone(190, 740, 0.16, 'triangle', 0.1);
  }

  public crumble() {
    this.playTone(620, 420, 0.045, 'square', 0.045);
  }

  public trap() {
    this.playTone(170, 78, 0.12, 'sawtooth', 0.07);
  }

  public death() {
    this.playTone(190, 48, 0.24, 'sawtooth', 0.11);
    this.playTone(110, 36, 0.3, 'square', 0.07, 0.03);
  }

  public doorOpen() {
    this.playTone(440, 587, 0.09, 'square', 0.06);
  }

  public levelComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n, 0.11, 'square', 0.07, i * 0.065);
    });
  }

  public click() {
    this.playTone(420, 310, 0.04, 'square', 0.045);
  }

  public rankUp() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.14, 'triangle', 0.09, i * 0.08);
    });
  }
}

export const soundEngine = new SoundEngine();
