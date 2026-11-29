export type SoundPresetId = 'jdm-turbo' | 'v8-muscle' | 'v10-f1' | 'rally-antilag' | 'ev-scifi' | 'custom-sample';

export interface SoundConfig {
  preset: SoundPresetId;
  cylinders: number;
  exhaustRasp: number; // 0..1
  turboWhine: number; // 0..1
  volume: number; // 0..1
  customSampleName?: string;
}

export const SOUND_PRESETS: Record<Exclude<SoundPresetId, 'custom-sample'>, { label: string; config: Omit<SoundConfig, 'volume'> }> = {
  'jdm-turbo': {
    label: 'JDM Turbo 4-Cyl (Lancer)',
    config: { preset: 'jdm-turbo', cylinders: 4, exhaustRasp: 0.5, turboWhine: 0.75 },
  },
  'v8-muscle': {
    label: 'V8 Muscle Rumble',
    config: { preset: 'v8-muscle', cylinders: 8, exhaustRasp: 0.72, turboWhine: 0.0 },
  },
  'v10-f1': {
    label: 'V10 F1 Screamer',
    config: { preset: 'v10-f1', cylinders: 10, exhaustRasp: 0.85, turboWhine: 0.15 },
  },
  'rally-antilag': {
    label: 'Rally Pops & Bangs',
    config: { preset: 'rally-antilag', cylinders: 4, exhaustRasp: 0.92, turboWhine: 0.9 },
  },
  'ev-scifi': {
    label: 'Sci-Fi Warp Drive',
    config: { preset: 'ev-scifi', cylinders: 6, exhaustRasp: 0.2, turboWhine: 1.0 },
  },
};

function makeExhaustCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = 2 + drive * 18;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

export class EngineSoundSynthesizer {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscTurbo: OscillatorNode | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private bodyPeak: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private turboGain: GainNode | null = null;

  private customBuffer: AudioBuffer | null = null;
  private customSource: AudioBufferSourceNode | null = null;

  private running = false;
  private lastThrottle = 0;

  private config: SoundConfig = {
    ...SOUND_PRESETS['jdm-turbo'].config,
    volume: 0.45,
  };

  isRunning(): boolean {
    return this.running;
  }

  getConfig(): SoundConfig {
    return { ...this.config };
  }

  async loadCustomSample(file: File): Promise<void> {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tmpCtx = this.ctx ?? new AudioCtx();
    const buf = await file.arrayBuffer();
    this.customBuffer = await tmpCtx.decodeAudioData(buf);
    if (!this.ctx) await tmpCtx.close();

    this.config = { ...this.config, preset: 'custom-sample', customSampleName: file.name };
    if (this.running) {
      this.stop();
      this.start();
    }
  }

  updateConfig(partial: Partial<SoundConfig>): void {
    const prevPreset = this.config.preset;
    this.config = { ...this.config, ...partial };
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.config.volume * 0.4, this.ctx.currentTime, 0.05);
    }
    if (this.shaper) {
      this.shaper.curve = makeExhaustCurve(this.config.exhaustRasp);
    }
    if (this.oscPrimary && this.oscSub) {
      this.oscPrimary.type = this.config.preset === 'ev-scifi' ? 'sine' : 'sawtooth';
      this.oscSub.type = this.config.exhaustRasp > 0.5 ? 'square' : 'triangle';
    }
    if (this.running && prevPreset !== this.config.preset && (prevPreset === 'custom-sample' || this.config.preset === 'custom-sample')) {
      this.stop();
      this.start();
    }
  }

  start(): void {
    if (this.running) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.config.volume * 0.4;
    this.masterGain.connect(this.ctx.destination);

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 280;
    this.filter.Q.value = 2.6;
    this.filter.connect(this.masterGain);

    if (this.config.preset === 'custom-sample' && this.customBuffer) {
      this.customSource = this.ctx.createBufferSource();
      this.customSource.buffer = this.customBuffer;
      this.customSource.loop = true;
      this.customSource.connect(this.filter);
      this.customSource.start();
      this.running = true;
      return;
    }

    this.bodyPeak = this.ctx.createBiquadFilter();
    this.bodyPeak.type = 'peaking';
    this.bodyPeak.frequency.value = 135;
    this.bodyPeak.Q.value = 2.2;
    this.bodyPeak.gain.value = 6;
    this.bodyPeak.connect(this.filter);

    this.shaper = this.ctx.createWaveShaper();
    this.shaper.curve = makeExhaustCurve(this.config.exhaustRasp);
    this.shaper.oversample = '2x';
    this.shaper.connect(this.bodyPeak);

    this.oscPrimary = this.ctx.createOscillator();
    this.oscPrimary.type = this.config.preset === 'ev-scifi' ? 'sine' : 'sawtooth';
    this.oscPrimary.frequency.value = 45;

    this.oscHarmonic = this.ctx.createOscillator();
    this.oscHarmonic.type = 'triangle';
    this.oscHarmonic.frequency.value = 90;

    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = this.config.exhaustRasp > 0.5 ? 'square' : 'triangle';
    this.oscSub.frequency.value = 22.5;

    const noiseLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) ch[i] = Math.random() * 2 - 1;
    this.noiseNode = this.ctx.createBufferSource();
    this.noiseNode.buffer = noiseBuf;
    this.noiseNode.loop = true;
    this.noiseGain = this.ctx.createGain();
    this.noiseGain.gain.value = 0.04;
    this.noiseNode.connect(this.noiseGain);
    this.noiseGain.connect(this.shaper);

    this.oscTurbo = this.ctx.createOscillator();
    this.oscTurbo.type = 'sine';
    this.oscTurbo.frequency.value = 1200;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;

    this.oscPrimary.connect(this.shaper);
    this.oscHarmonic.connect(this.shaper);
    this.oscSub.connect(this.shaper);
    this.oscTurbo.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);

    this.oscPrimary.start();
    this.oscHarmonic.start();
    this.oscSub.start();
    this.noiseNode.start();
    this.oscTurbo.start();
    this.running = true;
  }

  updateTelemetry(rpm: number, throttlePct: number, speedKmh: number): void {
    if (!this.running || !this.ctx || !this.filter) return;

    const now = this.ctx.currentTime;
    const safeRpm = Math.max(450, rpm);

    if (this.config.preset === 'custom-sample' && this.customSource) {
      const rate = 0.55 + (safeRpm / 6500) * 1.65;
      this.customSource.playbackRate.setTargetAtTime(rate, now, 0.05);
      this.filter.frequency.setTargetAtTime(600 + (throttlePct / 100) * 3500, now, 0.05);
      return;
    }

    if (!this.oscPrimary || !this.oscHarmonic || !this.oscSub || !this.oscTurbo || !this.turboGain || !this.noiseGain) {
      return;
    }

    const firingHz = (safeRpm / 60) * (this.config.cylinders / 2);
    const baseHz = this.config.preset === 'ev-scifi' ? 80 + safeRpm * 0.08 : Math.max(20, firingHz);

    this.oscPrimary.frequency.setTargetAtTime(baseHz, now, 0.04);
    this.oscHarmonic.frequency.setTargetAtTime(baseHz * 1.98, now, 0.04);
    this.oscSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.04);

    const cutoff = 180 + (safeRpm / 7000) * 1600 + (throttlePct / 100) * 1100 * this.config.exhaustRasp + speedKmh * 2;
    this.filter.frequency.setTargetAtTime(Math.min(5200, cutoff), now, 0.05);
    this.noiseGain.gain.setTargetAtTime(0.03 + (throttlePct / 100) * 0.12, now, 0.05);

    const turboFreq = 900 + (safeRpm / 7000) * 3400 + throttlePct * 12;
    const turboLevel = this.config.turboWhine * Math.max(0, (safeRpm - 1800) / 5000) * 0.14;
    this.oscTurbo.frequency.setTargetAtTime(turboFreq, now, 0.06);
    this.turboGain.gain.setTargetAtTime(turboLevel, now, 0.06);

    if (
      (this.config.preset === 'rally-antilag' || this.config.exhaustRasp > 0.75) &&
      this.lastThrottle - throttlePct > 20 &&
      safeRpm > 2000
    ) {
      this.triggerPop();
    }
    this.lastThrottle = throttlePct;
  }

  private triggerPop(): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 0.075;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const popFilter = this.ctx.createBiquadFilter();
    popFilter.type = 'bandpass';
    popFilter.frequency.value = 300;

    const popGain = this.ctx.createGain();
    popGain.gain.value = this.config.volume * 0.5;

    noise.connect(popFilter);
    popFilter.connect(popGain);
    popGain.connect(this.masterGain);
    noise.start();
  }

  stop(): void {
    if (!this.running) return;
    this.oscPrimary?.stop();
    this.oscHarmonic?.stop();
    this.oscSub?.stop();
    this.noiseNode?.stop();
    this.oscTurbo?.stop();
    this.customSource?.stop();
    this.ctx?.close();
    this.ctx = null;
    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.oscSub = null;
    this.noiseNode = null;
    this.noiseGain = null;
    this.oscTurbo = null;
    this.customSource = null;
    this.shaper = null;
    this.bodyPeak = null;
    this.filter = null;
    this.masterGain = null;
    this.turboGain = null;
    this.running = false;
  }
}
