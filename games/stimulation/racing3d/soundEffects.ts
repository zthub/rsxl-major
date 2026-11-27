import { isMusicMuted } from '../../../utils/gameAudio';
import { CarId } from './types';

let sharedAudioCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let cachedNoiseCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || isMusicMuted()) return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseCtx === ctx) {
    return cachedNoiseBuffer;
  }
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Warm single-pole filtered noise for smooth exhaust/airflow texture
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28;
    data[i] = last;
  }
  cachedNoiseBuffer = buffer;
  cachedNoiseCtx = ctx;
  return buffer;
}

function createWarmDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * amount);
  }
  return curve;
}

function playTone(
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {
    // Ignore locked audio context errors
  }
}

export function playCoinSfx(combo: number): void {
  const step = Math.min(combo, 6);
  const base = 660 + step * 55;
  playTone(base, base * 1.45, 0.14, 'sine', 0.09);
}

export function playNitroSfx(): void {
  playTone(220, 760, 0.28, 'sawtooth', 0.065);
  playTone(440, 1120, 0.24, 'triangle', 0.05, 0.03);
}

export function playNearMissSfx(): void {
  playTone(480, 240, 0.12, 'triangle', 0.06);
  playTone(980, 1480, 0.16, 'sine', 0.08, 0.04);
}

export function playShieldSfx(): void {
  playTone(523.25, 659.25, 0.16, 'sine', 0.075);
  playTone(659.25, 1046.5, 0.22, 'triangle', 0.065, 0.06);
}

export function playShieldBreakSfx(): void {
  playTone(880, 260, 0.22, 'triangle', 0.09);
  playTone(540, 190, 0.18, 'square', 0.045, 0.02);
}

export function playCrashSfx(): void {
  playTone(145, 42, 0.26, 'sawtooth', 0.14);
  playTone(95, 36, 0.22, 'triangle', 0.12, 0.02);
}

export function playStageUpSfx(): void {
  playTone(523.25, 523.25, 0.12, 'triangle', 0.08, 0);
  playTone(659.25, 659.25, 0.12, 'triangle', 0.08, 0.09);
  playTone(783.99, 1046.5, 0.24, 'sine', 0.09, 0.18);
}

export function playRampJumpSfx(): void {
  playTone(260, 720, 0.26, 'triangle', 0.085);
  playTone(520, 1080, 0.24, 'sine', 0.075, 0.05);
}

export function playRamSmashSfx(): void {
  playTone(185, 52, 0.24, 'sawtooth', 0.11);
  playTone(520, 960, 0.18, 'triangle', 0.08, 0.03);
}

export function playPowerupSfx(): void {
  playTone(587.33, 783.99, 0.14, 'sine', 0.08);
  playTone(783.99, 1174.66, 0.22, 'triangle', 0.075, 0.05);
}

export function playStarCoinSfx(): void {
  playTone(880, 1318.5, 0.14, 'sine', 0.085);
  playTone(1318.5, 1760, 0.18, 'sine', 0.07, 0.05);
}

export function playItemBoxSfx(): void {
  playTone(659.25, 880, 0.09, 'triangle', 0.075, 0);
  playTone(880, 1174.66, 0.09, 'triangle', 0.075, 0.07);
  playTone(1174.66, 1567.98, 0.16, 'sine', 0.085, 0.14);
}

export function playMissileLaunchSfx(): void {
  playTone(340, 980, 0.24, 'sawtooth', 0.08);
  playTone(680, 1480, 0.2, 'triangle', 0.06, 0.03);
}

export function playExplosionSfx(): void {
  playTone(180, 42, 0.34, 'sawtooth', 0.15);
  playTone(115, 32, 0.28, 'triangle', 0.13, 0.02);
}

export function playBananaDropSfx(): void {
  playTone(460, 260, 0.11, 'sine', 0.065);
}

export function playSlipSfx(): void {
  playTone(980, 340, 0.14, 'sine', 0.09, 0);
  playTone(760, 280, 0.18, 'triangle', 0.075, 0.11);
}

export function playWaterTrapSfx(): void {
  playTone(360, 620, 0.16, 'sine', 0.085, 0);
  playTone(540, 860, 0.2, 'sine', 0.075, 0.08);
}

export function playLightningSfx(): void {
  playTone(1850, 190, 0.28, 'sawtooth', 0.1);
  playTone(1240, 140, 0.24, 'square', 0.055, 0.05);
}

export function playAngelShieldSfx(): void {
  playTone(659.25, 830.61, 0.14, 'sine', 0.075, 0);
  playTone(987.77, 1318.51, 0.22, 'triangle', 0.075, 0.06);
}

export function playWarningBeepSfx(): void {
  playTone(940, 940, 0.07, 'square', 0.045, 0);
  playTone(1180, 1180, 0.08, 'square', 0.045, 0.11);
}

export function playCountdownBeepSfx(isGo: boolean): void {
  if (isGo) {
    playTone(1046.5, 1318.51, 0.24, 'triangle', 0.11, 0);
    playTone(1318.51, 1567.98, 0.26, 'sine', 0.1, 0.04);
  } else {
    playTone(523.25, 523.25, 0.14, 'triangle', 0.09, 0);
  }
}

interface EngineProfile {
  baseHz: number;
  maxHz: number;
  subType: OscillatorType;
  mainType: OscillatorType;
  harmRatio: number;
  overtoneType: OscillatorType;
  overtoneRatio: number;
  overtoneMix: number;
  filterMin: number;
  filterMax: number;
  drive: number;
  noiseMix: number;
}

const ENGINE_PROFILES: Record<CarId, EngineProfile> = {
  gt: {
    baseHz: 56,
    maxHz: 172,
    subType: 'triangle',
    mainType: 'sawtooth',
    harmRatio: 1.5,
    overtoneType: 'triangle',
    overtoneRatio: 2.0,
    overtoneMix: 0.22,
    filterMin: 260,
    filterMax: 1450,
    drive: 2.2,
    noiseMix: 0.08,
  },
  magnet: {
    baseHz: 78,
    maxHz: 255,
    subType: 'triangle',
    mainType: 'triangle',
    harmRatio: 2.0,
    overtoneType: 'sine',
    overtoneRatio: 3.0,
    overtoneMix: 0.28,
    filterMin: 380,
    filterMax: 2100,
    drive: 1.4,
    noiseMix: 0.11,
  },
  mammoth: {
    baseHz: 38,
    maxHz: 112,
    subType: 'sawtooth',
    mainType: 'sawtooth',
    harmRatio: 1.5,
    overtoneType: 'triangle',
    overtoneRatio: 0.5,
    overtoneMix: 0.35,
    filterMin: 180,
    filterMax: 920,
    drive: 2.8,
    noiseMix: 0.09,
  },
  f1: {
    baseHz: 92,
    maxHz: 310,
    subType: 'sawtooth',
    mainType: 'sawtooth',
    harmRatio: 1.5,
    overtoneType: 'sawtooth',
    overtoneRatio: 2.5,
    overtoneMix: 0.24,
    filterMin: 420,
    filterMax: 2400,
    drive: 2.4,
    noiseMix: 0.12,
  },
};

const GEAR_THRESHOLDS = [0.0, 0.17, 0.34, 0.51, 0.68, 0.85, 1.3] as const;

let lastPreviewBlipAt = 0;

export function playEngineRevBlip(carId: CarId, kind: 'preview' | 'launch'): void {
  try {
    const nowMs = performance.now();
    if (kind === 'preview' && nowMs - lastPreviewBlipAt < 90) return;
    if (kind === 'preview') lastPreviewBlipAt = nowMs;

    const ctx = getAudioContext();
    if (!ctx) return;

    const p = ENGINE_PROFILES[carId];
    const now = ctx.currentTime;
    const isLaunch = kind === 'launch';
    const dur = isLaunch ? 0.48 : 0.36;
    const peakDur = isLaunch ? 0.14 : 0.11;
    const peakGain = isLaunch ? 0.088 : 0.068;

    const subOsc = ctx.createOscillator();
    const mainOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    subOsc.type = p.subType;
    mainOsc.type = p.mainType;

    const idleHz = p.baseHz * 1.15;
    const revHz = p.baseHz + (p.maxHz - p.baseHz) * (isLaunch ? 0.72 : 0.55);
    const settleHz = p.baseHz * 1.05;

    subOsc.frequency.setValueAtTime(idleHz, now);
    subOsc.frequency.exponentialRampToValueAtTime(revHz, now + peakDur);
    subOsc.frequency.exponentialRampToValueAtTime(settleHz, now + dur);

    mainOsc.frequency.setValueAtTime(idleHz * p.harmRatio, now);
    mainOsc.frequency.exponentialRampToValueAtTime(revHz * p.harmRatio, now + peakDur);
    mainOsc.frequency.exponentialRampToValueAtTime(settleHz * p.harmRatio, now + dur);

    filter.type = 'lowpass';
    filter.Q.value = 2.6;
    filter.frequency.setValueAtTime(p.filterMin * 1.2, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.min(2600, p.filterMax * (isLaunch ? 0.92 : 0.75)),
      now + peakDur,
    );
    filter.frequency.exponentialRampToValueAtTime(p.filterMin, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    subOsc.connect(filter);
    mainOsc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    subOsc.start(now);
    mainOsc.start(now);
    subOsc.stop(now + dur + 0.02);
    mainOsc.stop(now + dur + 0.02);
  } catch {
    // Ignore locked audio context errors
  }
}

export interface EngineAudioState {
  active: boolean;
  gear: number;
  rpmNorm: number;
  muted: boolean;
  carId: CarId;
}

export interface EngineUpdateParams {
  dt: number;
  speed: number;
  baseSpeed: number;
  accelerating: boolean;
  braking: boolean;
  boosting: boolean;
  active: boolean;
}

interface EngineGraphNodes {
  ctx: AudioContext;
  oscSub: OscillatorNode;
  oscMain: OscillatorNode;
  oscOvertone: OscillatorNode;
  overtoneGain: GainNode;
  lfo: OscillatorNode;
  shaper: WaveShaperNode;
  exhaustFilter: BiquadFilterNode;
  noiseSource: AudioBufferSourceNode;
  noiseFilter: BiquadFilterNode;
  noiseGain: GainNode;
  masterGain: GainNode;
}

export class CarEngineAudio {
  private carId: CarId;
  private gear = 1;
  private currentRpm = 0.26;
  private shiftCooldown = 0;
  private activeState = false;
  private disposed = false;
  private graph: EngineGraphNodes | null = null;
  private readonly onVisibilityChange: () => void;

  constructor(initialCarId: CarId) {
    this.carId = initialCarId;
    this.onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.activeState = false;
        this.silenceGraph();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  public setCar(carId: CarId): void {
    if (this.carId === carId) return;
    this.carId = carId;
    if (!this.graph) return;
    const p = ENGINE_PROFILES[carId];
    const now = this.graph.ctx.currentTime;
    this.graph.oscSub.type = p.subType;
    this.graph.oscMain.type = p.mainType;
    this.graph.oscOvertone.type = p.overtoneType;
    this.graph.overtoneGain.gain.setTargetAtTime(p.overtoneMix, now, 0.04);
    this.graph.shaper.curve = createWarmDriveCurve(p.drive);
  }

  public resetGears(): void {
    this.gear = 1;
    this.currentRpm = 0.26;
    this.shiftCooldown = 0;
  }

  public setActive(active: boolean): void {
    if (this.disposed) return;
    const shouldSound = active && !isMusicMuted() && !(typeof document !== 'undefined' && document.hidden);
    if (!shouldSound) {
      this.activeState = false;
      this.silenceGraph();
      return;
    }
    this.activeState = true;
  }

  private silenceGraph(): void {
    if (!this.graph) return;
    try {
      const now = this.graph.ctx.currentTime;
      this.graph.masterGain.gain.setTargetAtTime(0.0001, now, 0.045);
    } catch {
      // Ignore already closed AudioContext
    }
  }

  private ensureGraph(): EngineGraphNodes | null {
    if (this.disposed) return null;
    const ctx = getAudioContext();
    if (!ctx) return null;

    if (this.graph) {
      if (this.graph.ctx !== ctx || this.graph.ctx.state === 'closed') {
        this.teardownGraph();
      } else {
        return this.graph;
      }
    }

    try {
      const p = ENGINE_PROFILES[this.carId];
      const now = ctx.currentTime;

      const oscSub = ctx.createOscillator();
      const oscMain = ctx.createOscillator();
      const oscOvertone = ctx.createOscillator();

      oscSub.type = p.subType;
      oscMain.type = p.mainType;
      oscOvertone.type = p.overtoneType;

      oscSub.frequency.setValueAtTime(p.baseHz, now);
      oscMain.frequency.setValueAtTime(p.baseHz * p.harmRatio * 1.012, now);
      oscOvertone.frequency.setValueAtTime(p.baseHz * p.overtoneRatio, now);

      const subGain = ctx.createGain();
      subGain.gain.value = 0.55;
      const mainGain = ctx.createGain();
      mainGain.gain.value = 0.42;
      const overtoneGain = ctx.createGain();
      overtoneGain.gain.value = p.overtoneMix;

      const preDriveMix = ctx.createGain();
      preDriveMix.gain.value = 0.85;

      const shaper = ctx.createWaveShaper();
      shaper.curve = createWarmDriveCurve(p.drive);
      shaper.oversample = '2x';

      const exhaustFilter = ctx.createBiquadFilter();
      exhaustFilter.type = 'lowpass';
      exhaustFilter.Q.value = 2.4;
      exhaustFilter.frequency.setValueAtTime(p.filterMin, now);

      const flutterGain = ctx.createGain();
      flutterGain.gain.value = 1.0;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(18, now);
      const lfoDepthGain = ctx.createGain();
      lfoDepthGain.gain.value = 0.14;
      lfo.connect(lfoDepthGain);
      lfoDepthGain.connect(flutterGain.gain);

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getNoiseBuffer(ctx);
      noiseSource.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.Q.value = 1.2;
      noiseFilter.frequency.setValueAtTime(600, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = p.noiseMix * 0.35;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);

      oscSub.connect(subGain);
      oscMain.connect(mainGain);
      oscOvertone.connect(overtoneGain);
      subGain.connect(preDriveMix);
      mainGain.connect(preDriveMix);
      overtoneGain.connect(preDriveMix);

      preDriveMix.connect(shaper);
      shaper.connect(exhaustFilter);
      exhaustFilter.connect(flutterGain);
      flutterGain.connect(masterGain);

      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(masterGain);

      masterGain.connect(ctx.destination);

      oscSub.start(now);
      oscMain.start(now);
      oscOvertone.start(now);
      lfo.start(now);
      noiseSource.start(now);

      this.graph = {
        ctx,
        oscSub,
        oscMain,
        oscOvertone,
        overtoneGain,
        lfo,
        shaper,
        exhaustFilter,
        noiseSource,
        noiseFilter,
        noiseGain,
        masterGain,
      };
      return this.graph;
    } catch {
      return null;
    }
  }

  private playUpshiftPop(ctx: AudioContext): void {
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } catch {
      // Ignore audio errors
    }
  }

  public update(params: EngineUpdateParams): void {
    if (this.disposed) return;

    const shouldSound =
      params.active && !isMusicMuted() && !(typeof document !== 'undefined' && document.hidden);

    if (!shouldSound) {
      this.activeState = false;
      this.silenceGraph();
      return;
    }

    const g = this.ensureGraph();
    if (!g) {
      this.activeState = false;
      return;
    }

    this.activeState = true;

    const dt = Math.max(0.001, Math.min(0.05, params.dt));
    const speedRatio = Math.max(0, Math.min(1.25, params.speed / Math.max(20, params.baseSpeed * 1.48)));

    // 6-gear automatic transmission with downshift hysteresis
    if (this.shiftCooldown > 0) {
      this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
    }

    const prevGear = this.gear;
    if (this.shiftCooldown <= 0) {
      const high = GEAR_THRESHOLDS[this.gear];
      const low = GEAR_THRESHOLDS[this.gear - 1];
      if (this.gear < 6 && speedRatio > high) {
        this.gear += 1;
        this.shiftCooldown = 0.2;
      } else if (this.gear > 1 && speedRatio < low - 0.03) {
        this.gear -= 1;
        this.shiftCooldown = 0.16;
      }
    }

    const low = GEAR_THRESHOLDS[this.gear - 1];
    const high = GEAR_THRESHOLDS[this.gear];
    const span = Math.max(0.08, high - low);
    const inGear = Math.max(0, Math.min(1.15, (speedRatio - low) / span));

    let targetRpm = 0.28 + inGear * 0.68;
    if (params.accelerating) targetRpm += 0.1;
    if (params.boosting) targetRpm += 0.16;
    if (params.braking) targetRpm -= 0.14;
    targetRpm = Math.max(0.18, Math.min(1.18, targetRpm));

    this.currentRpm += (targetRpm - this.currentRpm) * Math.min(1, dt * 10);

    if (this.gear > prevGear) {
      this.currentRpm = Math.max(0.45, this.currentRpm - 0.24);
      if (params.accelerating || params.boosting) {
        this.playUpshiftPop(g.ctx);
      }
    }

    const p = ENGINE_PROFILES[this.carId];
    const rpmNorm = Math.max(0, Math.min(1.18, this.currentRpm));
    const f0 = p.baseHz + (p.maxHz - p.baseHz) * rpmNorm;

    const filterNorm = Math.max(
      0,
      Math.min(
        1.15,
        rpmNorm + (params.accelerating ? 0.12 : 0) + (params.boosting ? 0.2 : 0) - (params.braking ? 0.18 : 0),
      ),
    );
    const cutoff = p.filterMin + (p.filterMax - p.filterMin) * filterNorm;

    const baseLevel = params.boosting
      ? 0.092
      : params.accelerating
        ? 0.068
        : params.braking
          ? 0.032
          : 0.048;
    const masterLevel = baseLevel * (0.76 + Math.min(1.15, rpmNorm) * 0.28);

    try {
      const now = g.ctx.currentTime;
      g.oscSub.frequency.setTargetAtTime(f0, now, 0.035);
      g.oscMain.frequency.setTargetAtTime(f0 * p.harmRatio * 1.012, now, 0.035);
      g.oscOvertone.frequency.setTargetAtTime(f0 * p.overtoneRatio, now, 0.035);
      g.lfo.frequency.setTargetAtTime(14 + rpmNorm * 32, now, 0.05);
      g.exhaustFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
      g.noiseFilter.frequency.setTargetAtTime(
        520 + rpmNorm * 1450 + (params.boosting ? 650 : 0),
        now,
        0.04,
      );
      g.noiseGain.gain.setTargetAtTime(
        p.noiseMix *
          (0.28 + rpmNorm * 0.55 + (params.accelerating ? 0.25 : 0) + (params.boosting ? 0.65 : 0)),
        now,
        0.04,
      );
      g.masterGain.gain.setTargetAtTime(masterLevel, now, 0.045);
    } catch {
      // Ignore audio automation error if context closes mid-frame
    }
  }

  public getState(): EngineAudioState {
    const muted = isMusicMuted();
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (muted || hidden) {
      this.activeState = false;
      this.silenceGraph();
    }
    return {
      active: this.activeState && !muted && !hidden && !this.disposed,
      gear: this.gear,
      rpmNorm: Number(this.currentRpm.toFixed(3)),
      muted,
      carId: this.carId,
    };
  }

  private teardownGraph(): void {
    const g = this.graph;
    if (!g) return;
    this.graph = null;
    try {
      const now = g.ctx.currentTime;
      g.masterGain.gain.setTargetAtTime(0.0001, now, 0.02);
    } catch {}
    const stoppables: Array<{ stop: (when?: number) => void; disconnect: () => void }> = [
      g.oscSub,
      g.oscMain,
      g.oscOvertone,
      g.lfo,
      g.noiseSource,
    ];
    for (const node of stoppables) {
      try {
        node.stop();
      } catch {}
      try {
        node.disconnect();
      } catch {}
    }
    try {
      g.masterGain.disconnect();
    } catch {}
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activeState = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.teardownGraph();
  }
}
