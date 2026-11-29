export type SoundPresetId = 'jdm-turbo' | 'v8-muscle' | 'v10-f1' | 'rally-antilag' | 'ev-scifi';

export interface SoundConfig {
  preset: SoundPresetId;
  cylinders: number;
  exhaustRasp: number; // 0..1
  turboWhine: number; // 0..1
  volume: number; // 0..1
}

export const SOUND_PRESETS: Record<SoundPresetId, { label: string; config: Omit<SoundConfig, 'volume'> }> = {
  'jdm-turbo': {
    label: 'JDM Turbo 4-Cyl (Lancer)',
    config: { preset: 'jdm-turbo', cylinders: 4, exhaustRasp: 0.45, turboWhine: 0.75 },
  },
  'v8-muscle': {
    label: 'V8 Muscle Rumble',
    config: { preset: 'v8-muscle', cylinders: 8, exhaustRasp: 0.7, turboWhine: 0.0 },
  },
  'v10-f1': {
    label: 'V10 F1 Screamer',
    config: { preset: 'v10-f1', cylinders: 10, exhaustRasp: 0.85, turboWhine: 0.15 },
  },
  'rally-antilag': {
    label: 'Rally Pops & Bangs',
    config: { preset: 'rally-antilag', cylinders: 4, exhaustRasp: 0.9, turboWhine: 0.9 },
  },
  'ev-scifi': {
    label: 'Sci-Fi Warp Drive',
    config: { preset: 'ev-scifi', cylinders: 6, exhaustRasp: 0.2, turboWhine: 1.0 },
  },
};

export class EngineSoundSynthesizer {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscTurbo: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private turboGain: GainNode | null = null;
  private running = false;
  private lastThrottle = 0;

  private config: SoundConfig = {
    ...SOUND_PRESETS['jdm-turbo'].config,
    volume: 0.4,
  };

  isRunning(): boolean {
    return this.running;
  }

  getConfig(): SoundConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<SoundConfig>): void {
    this.config = { ...this.config, ...partial };
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.config.volume * 0.35, this.ctx.currentTime, 0.05);
    }
    if (this.oscPrimary && this.oscSub) {
      this.oscPrimary.type = this.config.preset === 'ev-scifi' ? 'sine' : 'sawtooth';
      this.oscSub.type = this.config.exhaustRasp > 0.5 ? 'square' : 'triangle';
    }
  }

  start(): void {
    if (this.running) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 260;
    this.filter.Q.value = 3.2;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.config.volume * 0.35;

    this.oscPrimary = this.ctx.createOscillator();
    this.oscPrimary.type = this.config.preset === 'ev-scifi' ? 'sine' : 'sawtooth';
    this.oscPrimary.frequency.value = 45;

    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'triangle';
    this.oscSub.frequency.value = 22.5;

    this.oscTurbo = this.ctx.createOscillator();
    this.oscTurbo.type = 'sine';
    this.oscTurbo.frequency.value = 1200;

    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;

    this.oscPrimary.connect(this.filter);
    this.oscSub.connect(this.filter);
    this.filter.connect(this.masterGain);
    this.oscTurbo.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.oscPrimary.start();
    this.oscSub.start();
    this.oscTurbo.start();
    this.running = true;
  }

  updateTelemetry(rpm: number, throttlePct: number, speedKmh: number): void {
    if (!this.running || !this.ctx || !this.oscPrimary || !this.oscSub || !this.filter || !this.oscTurbo || !this.turboGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const safeRpm = Math.max(400, rpm);
    // 4-stroke firing frequency: (RPM / 60) * (cylinders / 2)
    const firingHz = (safeRpm / 60) * (this.config.cylinders / 2);
    const baseHz = this.config.preset === 'ev-scifi' ? 80 + safeRpm * 0.08 : Math.max(20, firingHz);

    this.oscPrimary.frequency.setTargetAtTime(baseHz, now, 0.04);
    this.oscSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.04);

    // Filter opens up with throttle + RPM + speed
    const cutoff = 160 + (safeRpm / 7000) * 1400 + (throttlePct / 100) * 900 * this.config.exhaustRasp + speedKmh * 2;
    this.filter.frequency.setTargetAtTime(Math.min(4800, cutoff), now, 0.05);

    // Turbo spool whine
    const turboFreq = 900 + (safeRpm / 7000) * 3400 + throttlePct * 12;
    const turboLevel = this.config.turboWhine * Math.max(0, (safeRpm - 1800) / 5000) * 0.14;
    this.oscTurbo.frequency.setTargetAtTime(turboFreq, now, 0.06);
    this.turboGain.gain.setTargetAtTime(turboLevel, now, 0.06);

    // Rally / JDM exhaust pop on sudden throttle lift
    if (
      (this.config.preset === 'rally-antilag' || this.config.exhaustRasp > 0.75) &&
      this.lastThrottle - throttlePct > 22 &&
      safeRpm > 2200
    ) {
      this.triggerPop();
    }
    this.lastThrottle = throttlePct;
  }

  private triggerPop(): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 0.07;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const popFilter = this.ctx.createBiquadFilter();
    popFilter.type = 'bandpass';
    popFilter.frequency.value = 320;

    const popGain = this.ctx.createGain();
    popGain.gain.value = this.config.volume * 0.45;

    noise.connect(popFilter);
    popFilter.connect(popGain);
    popGain.connect(this.masterGain);
    noise.start();
  }

  stop(): void {
    if (!this.running) return;
    this.oscPrimary?.stop();
    this.oscSub?.stop();
    this.oscTurbo?.stop();
    this.ctx?.close();
    this.ctx = null;
    this.oscPrimary = null;
    this.oscSub = null;
    this.oscTurbo = null;
    this.filter = null;
    this.masterGain = null;
    this.turboGain = null;
    this.running = false;
  }
}
