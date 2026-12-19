import {
  AUDIO_BGM_CATALOG,
  AUDIO_PERFORMANCE_BUDGET_ANDROID,
  AUDIO_SFX_CATALOG,
  AmbientLayerKind,
  BgmTrackId,
  CanonicalBgmId,
  getBgmTrackForBiome,
  getBgmTrackForMap,
  getBgmTrackForScreen,
  resolveCanonicalBgmId,
  SfxCategoryId,
} from '../data/audioCatalog';
import { DragonId, HeroId } from '../types/game';

export {
  AUDIO_BGM_CATALOG,
  AUDIO_PERFORMANCE_BUDGET_ANDROID,
  AUDIO_SFX_CATALOG,
  getBgmTrackForBiome,
  getBgmTrackForMap,
  getBgmTrackForScreen,
  resolveCanonicalBgmId,
};
export type { BgmTrackId, CanonicalBgmId, SfxCategoryId };

interface BgmThemeSpec {
  bpm: number;
  bassNotes: number[];
  chordIntervals: number[]; // Semitones above bass
  arpNotes: number[];
  melodyNotes: number[]; // Sparse heroic/atmospheric lead (0 = rest)
  padWave: OscillatorType;
  leadWave: OscillatorType;
  filterCutoff: number;
  drumIntensity: number; // 0..1
  shakerIntensity: number; // 0..1
  ambient: AmbientLayerKind;
  ambientLevel: number;
  loop: boolean;
  progressiveIntensity?: boolean;
  barsPerCycle?: number;
}

const BGM_THEMES: Record<CanonicalBgmId, BgmThemeSpec> = {
  title: {
    bpm: 74,
    bassNotes: [73.42, 65.41, 58.27, 65.41], // D2, C2, Bb1, C2 (Dorian dark fantasy)
    chordIntervals: [0, 7, 12, 15],
    arpNotes: [293.66, 349.23, 440, 523.25, 440, 349.23, 329.63, 293.66],
    melodyNotes: [587.33, 0, 523.25, 0, 440, 0, 466.16, 440, 392, 0, 349.23, 0, 329.63, 0, 293.66, 0],
    padWave: 'triangle',
    leadWave: 'sawtooth',
    filterCutoff: 1120,
    drumIntensity: 0.34,
    shakerIntensity: 0.14,
    ambient: 'sanctuary_echo',
    ambientLevel: 0.08,
    loop: true,
  },
  character_select: {
    bpm: 82,
    bassNotes: [98.0, 87.31, 82.41, 73.42], // G2, F2, E2, D2
    chordIntervals: [0, 7, 12, 15],
    arpNotes: [392.0, 466.16, 587.33, 698.46, 587.33, 466.16, 440.0, 392.0],
    melodyNotes: [587.33, 0, 698.46, 0, 659.25, 587.33, 523.25, 0, 440, 0, 523.25, 0, 493.88, 0, 440, 0],
    padWave: 'triangle',
    leadWave: 'triangle',
    filterCutoff: 1280,
    drumIntensity: 0.22,
    shakerIntensity: 0.18,
    ambient: 'mystic_shimmer',
    ambientLevel: 0.06,
    loop: true,
  },
  open_world: {
    bpm: 86,
    bassNotes: [110.0, 87.31, 98.0, 82.41], // A2, F2, G2, E2
    chordIntervals: [0, 7, 12, 16],
    arpNotes: [440, 523.25, 659.25, 783.99, 659.25, 523.25, 493.88, 440],
    melodyNotes: [659.25, 0, 0, 783.99, 739.99, 0, 659.25, 0, 587.33, 0, 0, 523.25, 493.88, 0, 440, 0],
    padWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 1350,
    drumIntensity: 0.24,
    shakerIntensity: 0.15,
    ambient: 'forest_breeze',
    ambientLevel: 0.11,
    loop: true,
  },
  forest: {
    bpm: 90,
    bassNotes: [82.41, 73.42, 65.41, 73.42], // E2, D2, C2, D2
    chordIntervals: [0, 7, 12, 15],
    arpNotes: [329.63, 392.0, 493.88, 587.33, 493.88, 392.0, 369.99, 329.63],
    melodyNotes: [659.25, 0, 587.33, 0, 493.88, 0, 523.25, 0, 587.33, 0, 493.88, 440, 392, 0, 329.63, 0],
    padWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 1200,
    drumIntensity: 0.28,
    shakerIntensity: 0.22,
    ambient: 'forest_breeze',
    ambientLevel: 0.16,
    loop: true,
  },
  ice: {
    bpm: 78,
    bassNotes: [65.41, 77.78, 87.31, 73.42], // C2, Eb2, F2, D2
    chordIntervals: [0, 7, 12, 19],
    arpNotes: [523.25, 622.25, 783.99, 1046.5, 783.99, 622.25, 587.33, 523.25],
    melodyNotes: [1046.5, 0, 932.33, 0, 783.99, 0, 0, 622.25, 698.46, 0, 587.33, 0, 523.25, 0, 0, 0],
    padWave: 'sine',
    leadWave: 'triangle',
    filterCutoff: 1780,
    drumIntensity: 0.18,
    shakerIntensity: 0.26,
    ambient: 'ice_wind',
    ambientLevel: 0.18,
    loop: true,
  },
  volcano: {
    bpm: 112,
    bassNotes: [73.42, 77.78, 73.42, 65.41], // D2, Eb2, D2, C2 (Phrygian threat)
    chordIntervals: [0, 7, 12, 13],
    arpNotes: [293.66, 311.13, 440.0, 311.13, 293.66, 440.0, 466.16, 440.0],
    melodyNotes: [293.66, 0, 311.13, 0, 440.0, 0, 466.16, 440.0, 349.23, 0, 311.13, 0, 293.66, 0, 0, 0],
    padWave: 'sawtooth',
    leadWave: 'sawtooth',
    filterCutoff: 1020,
    drumIntensity: 0.76,
    shakerIntensity: 0.35,
    ambient: 'lava_rumble',
    ambientLevel: 0.2,
    loop: true,
  },
  shadow: {
    bpm: 80,
    bassNotes: [61.74, 65.41, 58.27, 55.0], // B1, C2, Bb1, A1
    chordIntervals: [0, 6, 12, 15], // Tritone tension
    arpNotes: [246.94, 261.63, 349.23, 261.63, 233.08, 220.0, 185.0, 174.61],
    melodyNotes: [369.99, 0, 0, 349.23, 329.63, 0, 0, 246.94, 261.63, 0, 233.08, 0, 220.0, 0, 0, 0],
    padWave: 'sawtooth',
    leadWave: 'triangle',
    filterCutoff: 780,
    drumIntensity: 0.4,
    shakerIntensity: 0.2,
    ambient: 'shadow_drone',
    ambientLevel: 0.19,
    loop: true,
  },
  combat: {
    bpm: 124,
    bassNotes: [82.41, 82.41, 98.0, 73.42], // E2, E2, G2, D2
    chordIntervals: [0, 7, 12, 15],
    arpNotes: [329.63, 392.0, 493.88, 392.0, 329.63, 493.88, 587.33, 493.88],
    melodyNotes: [659.25, 0, 587.33, 659.25, 783.99, 0, 659.25, 0, 587.33, 0, 493.88, 523.25, 587.33, 0, 493.88, 0],
    padWave: 'sawtooth',
    leadWave: 'sawtooth',
    filterCutoff: 1320,
    drumIntensity: 0.78,
    shakerIntensity: 0.45,
    ambient: 'none',
    ambientLevel: 0,
    loop: true,
  },
  boss: {
    bpm: 132,
    bassNotes: [69.3, 73.42, 69.3, 82.41], // C#2, D2, C#2, E2
    chordIntervals: [0, 7, 12, 13],
    arpNotes: [277.18, 293.66, 415.3, 440.0, 415.3, 293.66, 329.63, 277.18],
    melodyNotes: [554.37, 0, 587.33, 554.37, 659.25, 0, 554.37, 0, 493.88, 0, 554.37, 0, 415.3, 0, 329.63, 0],
    padWave: 'sawtooth',
    leadWave: 'sawtooth',
    filterCutoff: 1450,
    drumIntensity: 0.92,
    shakerIntensity: 0.55,
    ambient: 'shadow_drone',
    ambientLevel: 0.14,
    loop: true,
  },
  boss_legendary: {
    bpm: 146,
    bassNotes: [69.3, 73.42, 82.41, 77.78], // C#2, D2, E2, Eb2
    chordIntervals: [0, 7, 12, 15, 19],
    arpNotes: [554.37, 587.33, 659.25, 830.61, 659.25, 587.33, 554.37, 493.88],
    melodyNotes: [830.61, 880.0, 830.61, 659.25, 739.99, 0, 830.61, 0, 987.77, 0, 880.0, 830.61, 659.25, 0, 554.37, 0],
    padWave: 'sawtooth',
    leadWave: 'square',
    filterCutoff: 1850,
    drumIntensity: 1.0,
    shakerIntensity: 0.72,
    ambient: 'lava_rumble',
    ambientLevel: 0.18,
    loop: true,
    progressiveIntensity: true,
  },
  dragon_sanctuary: {
    bpm: 68,
    bassNotes: [87.31, 98.0, 110.0, 73.42], // F2, G2, A2, D2 (Lydian/mystic)
    chordIntervals: [0, 7, 12, 16, 21],
    arpNotes: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0, 392.0, 349.23],
    melodyNotes: [659.25, 0, 0, 783.99, 880.0, 0, 0, 659.25, 587.33, 0, 0, 523.25, 440.0, 0, 0, 0],
    padWave: 'sine',
    leadWave: 'triangle',
    filterCutoff: 1450,
    drumIntensity: 0.14,
    shakerIntensity: 0.08,
    ambient: 'sanctuary_echo',
    ambientLevel: 0.15,
    loop: true,
  },
  incubation: {
    bpm: 70,
    bassNotes: [130.81, 146.83, 123.47, 110.0], // C3, D3, B2, A2
    chordIntervals: [0, 7, 12, 19],
    arpNotes: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 523.25],
    melodyNotes: [1046.5, 0, 987.77, 0, 783.99, 0, 0, 659.25, 880.0, 0, 783.99, 0, 659.25, 0, 0, 0],
    padWave: 'sine',
    leadWave: 'sine',
    filterCutoff: 1850,
    drumIntensity: 0.08,
    shakerIntensity: 0.05,
    ambient: 'mystic_shimmer',
    ambientLevel: 0.14,
    loop: true,
  },
  dragon_evolution: {
    bpm: 96,
    bassNotes: [73.42, 87.31, 98.0, 110.0], // Ascending majestic D-F-G-A
    chordIntervals: [0, 7, 12, 16, 19],
    arpNotes: [293.66, 369.99, 440.0, 587.33, 659.25, 739.99, 880.0, 1174.66],
    melodyNotes: [587.33, 0, 739.99, 0, 880.0, 0, 1174.66, 0, 1046.5, 0, 880.0, 0, 1174.66, 0, 1174.66, 0],
    padWave: 'triangle',
    leadWave: 'triangle',
    filterCutoff: 1950,
    drumIntensity: 0.56,
    shakerIntensity: 0.34,
    ambient: 'mystic_shimmer',
    ambientLevel: 0.16,
    loop: true,
    progressiveIntensity: true,
  },
  victory: {
    bpm: 112,
    bassNotes: [130.81, 146.83, 196.0, 130.81], // C3, D3, G3, C3
    chordIntervals: [0, 4, 7, 12],
    arpNotes: [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51, 1046.5],
    melodyNotes: [523.25, 659.25, 783.99, 1046.5, 0, 987.77, 1046.5, 1318.51],
    padWave: 'triangle',
    leadWave: 'triangle',
    filterCutoff: 2100,
    drumIntensity: 0.55,
    shakerIntensity: 0.28,
    ambient: 'none',
    ambientLevel: 0,
    loop: false,
    barsPerCycle: 2,
  },
  defeat: {
    bpm: 64,
    bassNotes: [73.42, 65.41, 58.27, 55.0], // D2, C2, Bb1, A1
    chordIntervals: [0, 3, 7, 12],
    arpNotes: [293.66, 261.63, 233.08, 220.0],
    melodyNotes: [440.0, 0, 392.0, 0, 349.23, 0, 293.66, 0],
    padWave: 'sawtooth',
    leadWave: 'sine',
    filterCutoff: 760,
    drumIntensity: 0.24,
    shakerIntensity: 0,
    ambient: 'shadow_drone',
    ambientLevel: 0.14,
    loop: false,
    barsPerCycle: 2,
  },
  menus: {
    bpm: 66,
    bassNotes: [73.42, 87.31, 82.41, 65.41],
    chordIntervals: [0, 7, 12],
    arpNotes: [293.66, 349.23, 440.0, 349.23],
    melodyNotes: [523.25, 0, 0, 440.0, 0, 0, 349.23, 0],
    padWave: 'sine',
    leadWave: 'sine',
    filterCutoff: 900,
    drumIntensity: 0.08,
    shakerIntensity: 0,
    ambient: 'sanctuary_echo',
    ambientLevel: 0.07,
    loop: true,
  },
};

interface BgmBus {
  track: CanonicalBgmId;
  gainNode: GainNode;
  filterNode: BiquadFilterNode;
  timerId: number | null;
  cleanupTimerId: number | null;
  ambientSource: AudioBufferSourceNode | null;
  ambientGain: GainNode | null;
  step: number;
  stopped: boolean;
}

class DarkoriaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private sfxEnabled = true;
  private sfxVolume = 0.55;
  private bgmEnabled = true;
  private bgmVolume = 0.42;
  private muted = false;

  // Dual-Bus crossfade BGM engine (prevents abrupt cuts & overlapping tracks)
  private activeBus: BgmBus | null = null;
  private fadingBuses = new Set<BgmBus>();
  private currentTrack: CanonicalBgmId | null = null;
  private desiredTrack: CanonicalBgmId | null = null;
  private regionBaseTrack: CanonicalBgmId | null = null;
  private temporaryTrackStack: CanonicalBgmId[] = [];
  private visibilityBound = false;

  // Android SFX voice limiter & anti-spam cooldowns
  private activeSfxVoices = 0;
  private lastSfxAt = new Map<SfxCategoryId, number>();
  private footstepToggle = false;

  public configure(
    sfxEnabled: boolean,
    sfxVolume: number,
    bgmEnabled?: boolean,
    bgmVolume?: number
  ): void {
    this.sfxEnabled = sfxEnabled;
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (typeof bgmEnabled === 'boolean') {
      this.bgmEnabled = bgmEnabled;
    }
    if (typeof bgmVolume === 'number') {
      this.bgmVolume = Math.max(0, Math.min(1, bgmVolume));
    }
    this.syncMasterAndBgmGains();
    if (!this.isBgmAudible()) {
      this.fadeOutAndStopAllBuses(0.28);
    } else if (this.desiredTrack && !this.activeBus && this.ctx && this.ctx.state === 'running') {
      this.crossfadeToTrack(this.desiredTrack, AUDIO_PERFORMANCE_BUDGET_ANDROID.fastCrossfadeSec);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.syncMasterAndBgmGains();
    if (this.muted) {
      this.fadeOutAndStopAllBuses(0.18);
    } else if (this.desiredTrack && this.isBgmAudible()) {
      const ctx = this.ensureContext(true);
      if (ctx) {
        this.crossfadeToTrack(this.desiredTrack, AUDIO_PERFORMANCE_BUDGET_ANDROID.fastCrossfadeSec);
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getCurrentTrack(): CanonicalBgmId | null {
    return this.currentTrack;
  }

  public getDesiredTrack(): CanonicalBgmId | null {
    return this.desiredTrack;
  }

  public getActiveSfxVoices(): number {
    return this.activeSfxVoices;
  }

  public getAudioCatalogSummary() {
    return {
      bgmCount: AUDIO_BGM_CATALOG.length,
      sfxCategoryCount: AUDIO_SFX_CATALOG.length,
      hasAnyStudioFiles: false,
      currentTrack: this.currentTrack,
      regionBaseTrack: this.regionBaseTrack,
      activeSfxVoices: this.activeSfxVoices,
    };
  }

  private isBgmAudible(): boolean {
    return !this.muted && this.bgmEnabled && this.bgmVolume > 0.01;
  }

  private isSfxAudible(): boolean {
    return !this.muted && this.sfxEnabled && this.sfxVolume > 0.01;
  }

  public unlockAudio(): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    if (this.desiredTrack && this.isBgmAudible() && !this.activeBus) {
      this.crossfadeToTrack(this.desiredTrack, AUDIO_PERFORMANCE_BUDGET_ANDROID.fastCrossfadeSec);
    }
  }

  private ensureContext(allowForBgm = false): AudioContext | null {
    if (!allowForBgm && !this.isSfxAudible()) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      } catch {
        return null;
      }
    }

    if (!this.masterGain && this.ctx) {
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.16;

      const master = this.ctx.createGain();
      master.gain.value = this.muted ? 0.0001 : 1.0;

      compressor.connect(master);
      master.connect(this.ctx.destination);
      this.compressor = compressor;
      this.masterGain = master;
    }

    if (!this.whiteNoiseBuffer && this.ctx) {
      this.whiteNoiseBuffer = this.createNoiseBuffer(this.ctx, false);
      this.pinkNoiseBuffer = this.createNoiseBuffer(this.ctx, true);
    }

    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.fadeOutAndStopAllBuses(0.2);
        } else if (this.desiredTrack && this.isBgmAudible()) {
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          this.crossfadeToTrack(
            this.desiredTrack,
            AUDIO_PERFORMANCE_BUDGET_ANDROID.fastCrossfadeSec
          );
        }
      });
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, pink: boolean): AudioBuffer {
    const len = Math.max(
      1,
      Math.floor(ctx.sampleRate * AUDIO_PERFORMANCE_BUDGET_ANDROID.sharedNoiseBufferSec)
    );
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    if (!pink) {
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }
    // Lightweight Paul Kellet pink-ish filter (warm foley, wind, lava rumble)
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.9));
    }
    return buf;
  }

  private getBgmTargetGain(): number {
    return this.isBgmAudible() ? Math.max(0.0001, this.bgmVolume * 0.28) : 0.0001;
  }

  private syncMasterAndBgmGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 1.0, now, 0.05);
    }
    if (this.activeBus) {
      this.activeBus.gainNode.gain.setTargetAtTime(this.getBgmTargetGain(), now, 0.12);
    }
  }

  public setRegionTrack(track: BgmTrackId): void {
    this.regionBaseTrack = resolveCanonicalBgmId(track);
    if (this.temporaryTrackStack.length === 0) {
      this.setBgmTrack(this.regionBaseTrack);
    }
  }

  public pushTemporaryTrack(track: BgmTrackId, fadeSec = 0.5): void {
    const canonical = resolveCanonicalBgmId(track);
    if (this.currentTrack === canonical && this.desiredTrack === canonical) {
      return;
    }
    const returnTrack = this.desiredTrack ?? this.currentTrack ?? this.regionBaseTrack;
    if (returnTrack && returnTrack !== canonical) {
      this.temporaryTrackStack.push(returnTrack);
    }
    this.setBgmTrack(canonical, fadeSec);
  }

  public popTemporaryTrack(fadeSec = 0.65): void {
    const previous = this.temporaryTrackStack.pop() ?? this.regionBaseTrack;
    if (previous) {
      this.setBgmTrack(previous, fadeSec);
    }
  }

  public setBgmTrack(
    track: BgmTrackId | null,
    fadeSec: number = AUDIO_PERFORMANCE_BUDGET_ANDROID.defaultCrossfadeSec
  ): void {
    if (!track) {
      this.stopBgm();
      return;
    }
    const canonical = resolveCanonicalBgmId(track);
    this.desiredTrack = canonical;

    if (!this.isBgmAudible()) {
      this.fadeOutAndStopAllBuses(0.25);
      return;
    }

    if (this.currentTrack === canonical && this.activeBus && !this.activeBus.stopped) {
      return;
    }

    const ctx = this.ensureContext(true);
    if (!ctx) return;
    this.crossfadeToTrack(canonical, fadeSec);
  }

  public stopBgm(fadeSec: number = AUDIO_PERFORMANCE_BUDGET_ANDROID.bgmFadeOutOnStopSec): void {
    this.desiredTrack = null;
    this.currentTrack = null;
    this.temporaryTrackStack = [];
    this.fadeOutAndStopAllBuses(fadeSec);
  }

  private disposeBusNodes(bus: BgmBus): void {
    bus.stopped = true;
    if (bus.timerId !== null) {
      window.clearInterval(bus.timerId);
      bus.timerId = null;
    }
    if (bus.cleanupTimerId !== null) {
      window.clearTimeout(bus.cleanupTimerId);
      bus.cleanupTimerId = null;
    }
    if (bus.ambientSource) {
      try {
        bus.ambientSource.stop();
      } catch {
        // Already stopped
      }
      try {
        bus.ambientSource.disconnect();
      } catch {
        // Already disconnected
      }
      bus.ambientSource = null;
    }
    try {
      bus.ambientGain?.disconnect();
    } catch {
      // Ignore
    }
    bus.ambientGain = null;
    try {
      bus.filterNode.disconnect();
      bus.gainNode.disconnect();
    } catch {
      // Ignore
    }
    this.fadingBuses.delete(bus);
  }

  private fadeOutBus(bus: BgmBus, fadeSec: number): void {
    if (bus.stopped) return;
    if (bus.timerId !== null) {
      window.clearInterval(bus.timerId);
      bus.timerId = null;
    }
    this.fadingBuses.add(bus);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      const g = bus.gainNode.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.exponentialRampToValueAtTime(0.0001, now + Math.max(0.08, fadeSec));
    }
    if (bus.cleanupTimerId !== null) {
      window.clearTimeout(bus.cleanupTimerId);
    }
    bus.cleanupTimerId = window.setTimeout(() => {
      this.disposeBusNodes(bus);
    }, Math.ceil(Math.max(0.1, fadeSec) * 1000) + 60);
  }

  private fadeOutAndStopAllBuses(fadeSec: number): void {
    if (this.activeBus) {
      const prev = this.activeBus;
      this.activeBus = null;
      this.fadeOutBus(prev, fadeSec);
    }
    this.fadingBuses.forEach((bus) => {
      this.fadeOutBus(bus, Math.min(fadeSec, 0.25));
    });
  }

  private crossfadeToTrack(track: CanonicalBgmId, fadeSec: number): void {
    if (!this.ctx || !this.compressor) return;

    // Fade out previous active bus smoothly so two tracks never stay stuck overlapping
    if (this.activeBus) {
      this.fadeOutBus(this.activeBus, fadeSec);
      this.activeBus = null;
    }

    const spec = BGM_THEMES[track];
    const now = this.ctx.currentTime;

    const filterNode = this.ctx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(spec.filterCutoff, now);
    filterNode.Q.value = track === 'ice' ? 1.4 : track === 'shadow' ? 1.1 : 0.75;

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(
      this.getBgmTargetGain(),
      now + Math.max(0.12, fadeSec)
    );

    filterNode.connect(gainNode);
    gainNode.connect(this.compressor);

    const bus: BgmBus = {
      track,
      gainNode,
      filterNode,
      timerId: null,
      cleanupTimerId: null,
      ambientSource: null,
      ambientGain: null,
      step: 0,
      stopped: false,
    };

    // Start subtle continuous biome ambient bed on this bus
    if (spec.ambient !== 'none' && spec.ambientLevel > 0 && this.pinkNoiseBuffer) {
      const ambSrc = this.ctx.createBufferSource();
      ambSrc.buffer = this.pinkNoiseBuffer;
      ambSrc.loop = true;

      const ambFilter = this.ctx.createBiquadFilter();
      if (spec.ambient === 'lava_rumble') {
        ambFilter.type = 'lowpass';
        ambFilter.frequency.value = 180;
      } else if (spec.ambient === 'ice_wind') {
        ambFilter.type = 'bandpass';
        ambFilter.frequency.value = 1450;
        ambFilter.Q.value = 2.4;
      } else if (spec.ambient === 'forest_breeze') {
        ambFilter.type = 'bandpass';
        ambFilter.frequency.value = 680;
        ambFilter.Q.value = 1.1;
      } else if (spec.ambient === 'shadow_drone') {
        ambFilter.type = 'lowpass';
        ambFilter.frequency.value = 290;
      } else {
        ambFilter.type = 'highpass';
        ambFilter.frequency.value = 920;
      }

      const ambGain = this.ctx.createGain();
      ambGain.gain.value = spec.ambientLevel;

      ambSrc.connect(ambFilter);
      ambFilter.connect(ambGain);
      ambGain.connect(gainNode);
      ambSrc.start(now);

      bus.ambientSource = ambSrc;
      bus.ambientGain = ambGain;
    }

    this.activeBus = bus;
    this.currentTrack = track;

    const stepMs = Math.max(115, Math.round((60 / spec.bpm / 2) * 1000)); // 8th-note grid
    const maxSteps = spec.loop ? Infinity : (spec.barsPerCycle ?? 2) * 8;

    const runStep = () => {
      if (bus.stopped || !this.ctx || !this.isBgmAudible()) return;
      if (this.ctx.state !== 'running') return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (bus.step >= maxSteps) {
        if (bus.timerId !== null) {
          window.clearInterval(bus.timerId);
          bus.timerId = null;
        }
        return;
      }

      const t = this.ctx.currentTime;
      const stepDur = stepMs / 1000;
      const stepInBar = bus.step % 8;
      const barIdx = Math.floor(bus.step / 8);
      const bassHz = spec.bassNotes[barIdx % spec.bassNotes.length];

      // Progressive intensity for legendary boss / dragon evolution themes
      const intensityBoost = spec.progressiveIntensity
        ? Math.min(1.28, 0.85 + (barIdx % 16) * 0.03)
        : 1.0;

      // 1. Orchestral Bass Drone + Chord Pad (detuned chorus shimmer)
      if (stepInBar === 0) {
        this.scheduleBusVoice(bus, bassHz, stepDur * 7.8, spec.padWave, 0.36 * intensityBoost, t);
        spec.chordIntervals.forEach((semi, idx) => {
          const hz = bassHz * Math.pow(2, semi / 12);
          this.scheduleBusVoice(
            bus,
            hz,
            stepDur * 7.6,
            idx % 2 === 0 ? 'sine' : spec.padWave,
            (idx === 0 ? 0.14 : 0.09) * intensityBoost,
            t
          );
        });
      } else if (stepInBar === 4 && spec.drumIntensity >= 0.58) {
        this.scheduleBusVoice(bus, bassHz, stepDur * 3.6, spec.padWave, 0.24 * intensityBoost, t);
      }

      // 2. Melodic Arpeggio Texture
      const arpHz = spec.arpNotes[bus.step % spec.arpNotes.length];
      if (spec.drumIntensity >= 0.68 || stepInBar % 2 === 0 || stepInBar === 5) {
        this.scheduleBusVoice(
          bus,
          arpHz,
          stepDur * (spec.drumIntensity >= 0.68 ? 0.92 : 1.75),
          spec.leadWave,
          (spec.drumIntensity >= 0.68 ? 0.18 : 0.13) * intensityBoost,
          t
        );
      }

      // 3. Heroic / Atmospheric Lead Motif
      if (spec.melodyNotes.length > 0) {
        const leadHz = spec.melodyNotes[bus.step % spec.melodyNotes.length];
        if (leadHz > 0) {
          this.scheduleBusVoice(
            bus,
            leadHz,
            stepDur * (spec.loop ? 2.1 : 3.2),
            spec.leadWave === 'square' ? 'sawtooth' : 'triangle',
            0.16 * intensityBoost,
            t
          );
        }
      }

      // 4. Cinematic Percussion (War Drum + Filtered Noise Shaker/Snare)
      if (spec.drumIntensity > 0.1) {
        const hitKick =
          stepInBar === 0 ||
          (spec.drumIntensity >= 0.45 && stepInBar === 4) ||
          (spec.drumIntensity >= 0.85 && (stepInBar === 3 || stepInBar === 6));
        if (hitKick) {
          this.scheduleBusDrum(bus, t, 112, 40, 0.18, 0.42 * spec.drumIntensity * intensityBoost);
        }
      }
      if (spec.shakerIntensity > 0.05 && this.whiteNoiseBuffer) {
        const hitSnare =
          (spec.shakerIntensity >= 0.35 && (stepInBar === 2 || stepInBar === 6)) ||
          stepInBar % 2 === 1;
        if (hitSnare) {
          this.scheduleBusNoiseHit(
            bus,
            t,
            stepInBar === 2 || stepInBar === 6 ? 1200 : 3200,
            stepInBar === 2 || stepInBar === 6 ? 0.09 : 0.045,
            0.11 * spec.shakerIntensity * intensityBoost
          );
        }
      }

      bus.step += 1;
    };

    runStep();
    bus.timerId = window.setInterval(runStep, stepMs);
  }

  private scheduleBusVoice(
    bus: BgmBus,
    freq: number,
    duration: number,
    type: OscillatorType,
    level: number,
    startTime: number
  ): void {
    if (!this.ctx || bus.stopped) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(36, freq), startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(level, startTime + Math.min(0.09, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(bus.filterNode);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private scheduleBusDrum(
    bus: BgmBus,
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    level: number
  ): void {
    if (!this.ctx || bus.stopped) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(level, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(bus.filterNode);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private scheduleBusNoiseHit(
    bus: BgmBus,
    startTime: number,
    cutoffHz: number,
    duration: number,
    level: number
  ): void {
    if (!this.ctx || !this.whiteNoiseBuffer || bus.stopped) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = cutoffHz;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(level, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus.filterNode);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  // =========================================================================
  // SMART SFX ENGINE (Voice Limiter + Cooldowns + Natural Pitch/Gain Jitter)
  // =========================================================================

  private canTriggerSfx(category: SfxCategoryId, bypassCooldown = false): boolean {
    if (!this.isSfxAudible()) return false;
    if (this.activeSfxVoices >= AUDIO_PERFORMANCE_BUDGET_ANDROID.maxSimultaneousSfxVoices) {
      return false;
    }
    if (!bypassCooldown) {
      const meta = AUDIO_SFX_CATALOG.find((c) => c.id === category);
      const minCd = meta?.minCooldownMs ?? 45;
      const nowMs = Date.now();
      const prev = this.lastSfxAt.get(category) ?? 0;
      if (nowMs - prev < minCd) return false;
      this.lastSfxAt.set(category, nowMs);
    }
    return true;
  }

  private jitter(base: number, variancePct: number): number {
    if (variancePct <= 0) return base;
    const delta = (Math.random() * 2 - 1) * (variancePct / 100);
    return base * (1 + delta);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainScale = 0.2,
    delay = 0,
    variancePct = 5
  ): void {
    const ctx = this.ensureContext(false);
    if (!ctx || !this.compressor) return;
    if (this.activeSfxVoices >= AUDIO_PERFORMANCE_BUDGET_ANDROID.maxSimultaneousSfxVoices) return;

    this.activeSfxVoices += 1;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const pMult = this.jitter(1, variancePct);
    const gMult = this.jitter(1, 8);
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(36, freqStart * pMult), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, freqEnd * pMult), now + duration);

    const peak = Math.min(0.42, gainScale * gMult * this.sfxVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.compressor);
    let released = false;
    let fallbackTimer: number | null = null;
    const release = () => {
      if (released) return;
      released = true;
      if (fallbackTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    };
    osc.onended = release;
    if (typeof window !== 'undefined') {
      fallbackTimer = window.setTimeout(release, Math.ceil((delay + duration) * 1000) + 120);
    }
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playNoiseBurst(
    cutoffStart: number,
    cutoffEnd: number,
    duration: number,
    filterType: BiquadFilterType,
    gainScale = 0.16,
    usePink = true,
    delay = 0,
    q = 1.2
  ): void {
    const ctx = this.ensureContext(false);
    const buf = usePink ? this.pinkNoiseBuffer : this.whiteNoiseBuffer;
    if (!ctx || !buf || !this.compressor) return;
    if (this.activeSfxVoices >= AUDIO_PERFORMANCE_BUDGET_ANDROID.maxSimultaneousSfxVoices) return;

    this.activeSfxVoices += 1;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    const pMult = this.jitter(1, 10);
    filter.frequency.setValueAtTime(Math.max(60, cutoffStart * pMult), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, cutoffEnd * pMult), now + duration);

    const gain = ctx.createGain();
    const peak = Math.min(0.45, gainScale * this.jitter(1, 9) * this.sfxVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    let released = false;
    let fallbackTimer: number | null = null;
    const release = () => {
      if (released) return;
      released = true;
      if (fallbackTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    };
    src.onended = release;
    if (typeof window !== 'undefined') {
      fallbackTimer = window.setTimeout(release, Math.ceil((delay + duration) * 1000) + 120);
    }
    src.start(now, Math.random() * 0.4, duration + 0.03);
  }

  // =========================================================================
  // 21-CATEGORY CINEMATIC SFX API (Backward-compatible + New Foley)
  // =========================================================================

  public playUiClick(): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('interface')) return;
    this.playTone(540, 390, 0.05, 'triangle', 0.12, 0, 4);
  }

  public playNotification(): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('notificacoes')) return;
    this.playTone(659.25, 880, 0.14, 'triangle', 0.16, 0, 2);
    this.playTone(987.77, 1318.5, 0.22, 'sine', 0.14, 0.09, 2);
  }

  public playEpicStart(): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('chefes', true)) return;
    this.playNoiseBurst(900, 180, 0.35, 'lowpass', 0.2, true, 0);
    this.playTone(146.83, 110, 0.36, 'sawtooth', 0.22, 0, 2);
    this.playTone(293.66, 440, 0.28, 'triangle', 0.18, 0.04, 2);
    this.playTone(587.33, 880, 0.38, 'sine', 0.17, 0.1, 2);
  }

  public playSwordSlash(): void {
    if (!this.canTriggerSfx('espadas')) return;
    this.playNoiseBurst(2600, 520, 0.12, 'bandpass', 0.2, false, 0, 1.5);
    this.playTone(460, 160, 0.09, 'sawtooth', 0.11, 0, 10);
  }

  public playAxeSwing(): void {
    if (!this.canTriggerSfx('machados')) return;
    this.playNoiseBurst(950, 180, 0.17, 'lowpass', 0.24, true, 0, 1.1);
    this.playTone(240, 82, 0.14, 'triangle', 0.18, 0, 9);
  }

  public playShieldBlock(): void {
    if (!this.canTriggerSfx('escudos')) return;
    this.playNoiseBurst(3200, 900, 0.09, 'bandpass', 0.22, false, 0, 2.2);
    this.playTone(580, 280, 0.12, 'square', 0.14, 0, 7);
    this.playTone(1160, 740, 0.08, 'triangle', 0.1, 0.01, 6);
  }

  public playArmorClink(): void {
    if (!this.canTriggerSfx('armaduras')) return;
    this.playNoiseBurst(4200, 2400, 0.06, 'highpass', 0.1, false, 0, 1.8);
    this.playTone(1240, 880, 0.07, 'triangle', 0.08, 0, 8);
  }

  public playFootstep(isRunning = false): void {
    const cat: SfxCategoryId = isRunning ? 'corridas' : 'passos';
    if (!this.canTriggerSfx(cat)) return;
    this.footstepToggle = !this.footstepToggle;
    const baseFreq = isRunning ? (this.footstepToggle ? 540 : 460) : this.footstepToggle ? 380 : 320;
    this.playNoiseBurst(baseFreq, 120, isRunning ? 0.065 : 0.08, 'lowpass', isRunning ? 0.12 : 0.08, true, 0);
  }

  public playFireSpell(): void {
    if (!this.canTriggerSfx('fogo')) return;
    this.playNoiseBurst(1600, 280, 0.26, 'bandpass', 0.24, true, 0, 0.9);
    this.playTone(210, 95, 0.22, 'sawtooth', 0.15, 0, 9);
  }

  public playIceSpell(): void {
    if (!this.canTriggerSfx('gelo')) return;
    this.playNoiseBurst(4800, 1600, 0.18, 'highpass', 0.18, false, 0, 2.0);
    this.playTone(1320, 1980, 0.16, 'sine', 0.14, 0, 7);
    this.playTone(980, 620, 0.14, 'triangle', 0.12, 0.04, 8);
  }

  public playExplosion(): void {
    if (!this.canTriggerSfx('explosoes')) return;
    this.playNoiseBurst(780, 90, 0.42, 'lowpass', 0.34, true, 0, 0.8);
    this.playTone(128, 38, 0.36, 'sine', 0.28, 0, 7);
  }

  public playWingFlap(): void {
    if (!this.canTriggerSfx('asas')) return;
    this.playNoiseBurst(420, 140, 0.22, 'bandpass', 0.18, true, 0, 0.8);
  }

  public playMonsterGrowl(): void {
    if (!this.canTriggerSfx('monstros')) return;
    this.playNoiseBurst(520, 180, 0.2, 'bandpass', 0.15, true, 0, 1.5);
    this.playTone(145, 76, 0.22, 'sawtooth', 0.14, 0, 12);
  }

  public playBossRoar(): void {
    if (!this.canTriggerSfx('chefes', true)) return;
    this.playNoiseBurst(680, 120, 0.52, 'lowpass', 0.3, true, 0, 1.1);
    this.playTone(132, 54, 0.55, 'sawtooth', 0.28, 0, 4);
    this.playTone(264, 108, 0.46, 'sawtooth', 0.16, 0.06, 5);
  }

  public playAmbientDragonEcho(): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('dragoes')) return;
    this.playNoiseBurst(540, 160, 0.45, 'bandpass', 0.14, true, 0, 1.4);
    this.playTone(175, 92, 0.52, 'sawtooth', 0.15, 0, 5);
    this.playTone(330, 185, 0.4, 'triangle', 0.11, 0.1, 5);
    this.playTone(125, 68, 0.46, 'sine', 0.13, 0.18, 5);
  }

  public playAttack(archetype: string): void {
    switch (archetype) {
      case 'melee_cleave':
        this.playSwordSlash();
        break;
      case 'ranged_arrow':
        if (!this.canTriggerSfx('espadas')) return;
        this.playNoiseBurst(3800, 1100, 0.075, 'bandpass', 0.15, false, 0, 2.2);
        this.playTone(720, 410, 0.075, 'triangle', 0.11, 0, 9);
        break;
      case 'magic_orb':
        if (!this.canTriggerSfx('magias')) return;
        this.playTone(460, 690, 0.12, 'sine', 0.13, 0, 8);
        this.playTone(690, 520, 0.09, 'triangle', 0.08, 0.03, 7);
        break;
      case 'fast_daggers':
        if (!this.canTriggerSfx('espadas')) return;
        this.playNoiseBurst(4400, 1400, 0.06, 'highpass', 0.14, false, 0);
        this.playTone(880, 490, 0.055, 'sawtooth', 0.09, 0, 11);
        break;
      case 'holy_hammer':
        this.playAxeSwing();
        break;
      default:
        this.playSwordSlash();
    }
  }

  public playHeroSignature(heroId: HeroId, slot: 1 | 2 | 3 | 4): void {
    const isUlt = slot === 4;
    if (!this.canTriggerSfx('magias')) return;
    switch (heroId) {
      case 'kael':
        this.playNoiseBurst(2200, 320, isUlt ? 0.34 : 0.18, 'bandpass', isUlt ? 0.28 : 0.2, false, 0);
        this.playTone(isUlt ? 160 : 230, isUlt ? 70 : 105, isUlt ? 0.34 : 0.18, 'sawtooth', 0.22, 0, 6);
        this.playTone(520, isUlt ? 980 : 680, isUlt ? 0.3 : 0.14, 'triangle', 0.16, 0.04, 5);
        break;
      case 'lunara':
        this.playIceSpell();
        this.playTone(780, isUlt ? 1320 : 1040, isUlt ? 0.28 : 0.14, 'triangle', 0.18, 0, 6);
        if (isUlt) this.playTone(1046, 1568, 0.34, 'sine', 0.18, 0.1, 4);
        break;
      case 'morvan':
        this.playNoiseBurst(1100, 220, isUlt ? 0.42 : 0.22, 'lowpass', 0.22, true, 0);
        this.playTone(210, isUlt ? 540 : 420, isUlt ? 0.36 : 0.2, 'sine', 0.2, 0, 6);
        this.playTone(315, 165, isUlt ? 0.38 : 0.18, 'sawtooth', 0.15, 0.06, 6);
        break;
      case 'ryker':
        this.playNoiseBurst(4600, 900, 0.11, 'highpass', 0.18, false, 0);
        this.playTone(1050, 460, 0.09, 'sawtooth', 0.18, 0, 8);
        this.playTone(1240, 520, 0.09, 'sawtooth', 0.18, 0.06, 8);
        if (isUlt) this.playExplosion();
        break;
      case 'theron':
        this.playTone(392, 587.33, isUlt ? 0.34 : 0.18, 'triangle', 0.2, 0, 5);
        this.playTone(587.33, 880, isUlt ? 0.38 : 0.2, 'sine', 0.18, 0.06, 5);
        if (isUlt) this.playNoiseBurst(1600, 340, 0.35, 'bandpass', 0.2, true, 0.08);
        break;
    }
  }

  public playDragonRoar(dragonId?: DragonId | null): void {
    if (!this.canTriggerSfx('rugidos')) return;
    this.playNoiseBurst(720, 150, 0.38, 'bandpass', 0.24, true, 0, 1.2);
    switch (dragonId) {
      case 'ignar':
        this.playTone(145, 72, 0.38, 'sawtooth', 0.24, 0, 5);
        this.playTone(310, 140, 0.3, 'sawtooth', 0.16, 0.08, 6);
        break;
      case 'glacius':
        this.playTone(620, 980, 0.26, 'sine', 0.18, 0, 5);
        this.playTone(210, 120, 0.32, 'triangle', 0.2, 0.05, 5);
        break;
      case 'noxar':
        this.playTone(130, 58, 0.42, 'sawtooth', 0.22, 0, 5);
        this.playTone(440, 190, 0.28, 'sine', 0.16, 0.06, 6);
        break;
      case 'sylvara':
        this.playTone(293.66, 440, 0.26, 'triangle', 0.18, 0, 4);
        this.playTone(440, 659.25, 0.32, 'sine', 0.16, 0.09, 4);
        break;
      case 'aetherion':
        this.playTone(523.25, 783.99, 0.28, 'triangle', 0.2, 0, 4);
        this.playTone(783.99, 1046.5, 0.36, 'sine', 0.2, 0.08, 4);
        break;
      default:
        this.playTone(180, 90, 0.32, 'sawtooth', 0.2, 0, 6);
        this.playTone(360, 220, 0.24, 'triangle', 0.16, 0.07, 6);
    }
  }

  public playHit(isCrit = false): void {
    if (!this.canTriggerSfx('impactos')) return;
    if (isCrit) {
      this.playNoiseBurst(2800, 420, 0.1, 'bandpass', 0.22, false, 0, 1.4);
      this.playTone(620, 940, 0.085, 'sawtooth', 0.15, 0, 10);
    } else {
      this.playNoiseBurst(1200, 260, 0.055, 'lowpass', 0.12, true, 0);
      this.playTone(180, 95, 0.055, 'square', 0.08, 0, 11);
    }
  }

  public playPlayerHurt(): void {
    if (!this.canTriggerSfx('impactos')) return;
    this.playNoiseBurst(680, 160, 0.14, 'lowpass', 0.22, true, 0);
    this.playTone(150, 65, 0.16, 'sawtooth', 0.2, 0, 8);
  }

  public playXpPickup(): void {
    if (!this.canTriggerSfx('recompensas')) return;
    this.playTone(640, 960, 0.07, 'sine', 0.1, 0, 8);
  }

  public playCoinPickup(): void {
    if (!this.canTriggerSfx('recompensas')) return;
    this.playTone(880, 1320, 0.085, 'triangle', 0.12, 0, 7);
  }

  public playSpecial(): void {
    if (!this.canTriggerSfx('magias')) return;
    this.playNoiseBurst(1800, 420, 0.2, 'bandpass', 0.18, true, 0);
    this.playTone(220, 660, 0.22, 'sawtooth', 0.2, 0, 6);
    this.playTone(440, 880, 0.26, 'triangle', 0.16, 0.06, 6);
  }

  public playLevelUp(): void {
    if (!this.canTriggerSfx('notificacoes', true)) return;
    this.playTone(440, 440, 0.11, 'triangle', 0.2, 0, 2);
    this.playTone(554.37, 554.37, 0.11, 'triangle', 0.2, 0.09, 2);
    this.playTone(659.25, 880, 0.28, 'triangle', 0.24, 0.18, 2);
  }

  public playBossWarning(): void {
    this.playBossRoar();
    this.playTone(130, 72, 0.42, 'sawtooth', 0.26, 0.36, 3);
  }

  public playVictory(): void {
    if (!this.canTriggerSfx('notificacoes', true)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.015, 0.26, 'triangle', 0.22, i * 0.11, 2);
    });
  }

  public playDefeat(): void {
    if (!this.canTriggerSfx('notificacoes', true)) return;
    const notes = [330, 293.66, 246.94, 196];
    notes.forEach((n, i) => {
      this.playTone(n, n * 0.96, 0.26, 'sawtooth', 0.18, i * 0.13, 2);
    });
  }

  public playChestOpen(): void {
    if (!this.canTriggerSfx('baus', true)) return;
    this.playArmorClink();
    this.playTone(392, 587.33, 0.14, 'triangle', 0.2, 0, 4);
    this.playTone(587.33, 880, 0.26, 'triangle', 0.22, 0.12, 4);
  }

  public playClueFound(): void {
    if (!this.canTriggerSfx('notificacoes')) return;
    this.playTone(523.25, 659.25, 0.14, 'sine', 0.18, 0, 3);
    this.playTone(659.25, 987.77, 0.24, 'triangle', 0.2, 0.1, 3);
  }

  public playDungeonUnlocked(): void {
    if (!this.canTriggerSfx('baus', true)) return;
    this.playNoiseBurst(540, 140, 0.35, 'lowpass', 0.2, true, 0);
    this.playTone(196, 293.66, 0.22, 'sawtooth', 0.18, 0, 3);
    this.playTone(293.66, 440, 0.26, 'triangle', 0.22, 0.14, 3);
    this.playTone(440, 587.33, 0.38, 'sine', 0.22, 0.28, 3);
  }

  public playEggDiscovered(): void {
    if (!this.canTriggerSfx('dragoes', true)) return;
    const chord = [392, 493.88, 587.33, 783.99, 1046.5];
    chord.forEach((n, i) => {
      this.playTone(n, n * 1.012, 0.32, 'triangle', 0.22, i * 0.09, 2);
    });
  }

  public playIncubatePulse(): void {
    if (!this.canTriggerSfx('dragoes')) return;
    this.playTone(320, 480, 0.14, 'sine', 0.16, 0, 4);
    this.playTone(480, 640, 0.18, 'triangle', 0.14, 0.08, 4);
  }

  public playEggHeartbeat(dragonId?: DragonId | null, progressPct = 50): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('dragoes')) return;
    const intensity = 0.16 + Math.min(1, Math.max(0, progressPct / 100)) * 0.12;
    this.playTone(96, 52, 0.14, 'sine', intensity, 0, 3);
    this.playTone(82, 46, 0.16, 'sine', intensity * 0.85, 0.18, 3);
    const elementFreq: Record<DragonId, number> = {
      ignar: 240,
      glacius: 720,
      noxar: 185,
      sylvara: 440,
      aetherion: 660,
    };
    const tone = dragonId ? elementFreq[dragonId] : 340;
    this.playTone(tone, tone * 1.18, 0.19, 'triangle', 0.09, 0.24, 3);
    if (progressPct >= 45) {
      this.playNoiseBurst(2600, 900, 0.06, 'highpass', 0.08, false, 0.32);
    }
  }

  public playEggCrackStage(): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('dragoes')) return;
    this.playNoiseBurst(3100, 820, 0.1, 'highpass', 0.16, false, 0);
    this.playTone(860, 410, 0.09, 'sawtooth', 0.12, 0, 6);
    this.playTone(520, 780, 0.18, 'triangle', 0.14, 0.06, 4);
  }

  public playDragonHatch(): void {
    if (!this.canTriggerSfx('dragoes', true)) return;
    this.playNoiseBurst(1800, 260, 0.32, 'bandpass', 0.22, true, 0);
    this.playTone(130, 260, 0.32, 'sawtooth', 0.22, 0, 3);
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.32, 'triangle', 0.22, 0.16 + i * 0.085, 2);
    });
  }

  public playBirthRumble(dragonId: DragonId): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('dragoes')) return;
    const baseByDragon: Record<DragonId, number> = {
      ignar: 92,
      glacius: 148,
      noxar: 76,
      sylvara: 118,
      aetherion: 164,
    };
    const base = baseByDragon[dragonId];
    this.playNoiseBurst(320, 80, 0.55, 'lowpass', 0.2, true, 0);
    this.playTone(base, base * 1.38, 0.55, 'sawtooth', 0.15, 0, 4);
    this.playTone(base * 2, base * 2.4, 0.42, 'triangle', 0.11, 0.14, 4);
  }

  public playBirthShellShatter(dragonId: DragonId): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('dragoes', true)) return;
    this.playNoiseBurst(3600, 420, 0.26, 'bandpass', 0.28, false, 0);
    this.playTone(1240, 260, 0.18, 'sawtooth', 0.2, 0, 5);
    this.playTone(140, 48, 0.48, 'sine', 0.26, 0.02, 4);
    const shimmerFreq: Record<DragonId, number> = {
      ignar: 440,
      glacius: 1046,
      noxar: 311,
      sylvara: 659,
      aetherion: 880,
    };
    const s = shimmerFreq[dragonId];
    this.playTone(s, s * 1.5, 0.44, 'triangle', 0.18, 0.12, 3);
  }

  public playDragonElementalRoar(dragonId: DragonId): void {
    this.unlockAudio();
    this.playDragonRoar(dragonId);
    if (dragonId === 'ignar') this.playFireSpell();
    if (dragonId === 'glacius') this.playIceSpell();
  }

  public playBirthBondChime(): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('dragoes', true)) return;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1567.98];
    chord.forEach((n, idx) => {
      this.playTone(n, n * 1.008, 0.46, 'triangle', 0.18, idx * 0.085, 2);
    });
  }

  public playDragonEvolution(): void {
    this.unlockAudio();
    if (!this.canTriggerSfx('dragoes', true)) return;
    this.playNoiseBurst(1200, 320, 0.42, 'bandpass', 0.18, true, 0);
    this.playTone(130.81, 261.63, 0.42, 'sawtooth', 0.18, 0, 2);
    const asc = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51];
    asc.forEach((n, idx) => {
      this.playTone(n, n * 1.015, 0.38, 'triangle', 0.2, 0.1 + idx * 0.075, 2);
    });
  }

  public playDragonSkill(): void {
    if (!this.canTriggerSfx('dragoes')) return;
    this.playWingFlap();
    this.playTone(340, 680, 0.14, 'triangle', 0.14, 0, 6);
    this.playTone(510, 290, 0.18, 'sine', 0.13, 0.07, 6);
  }

  public playDodge(): void {
    if (!this.canTriggerSfx('esquivas')) return;
    this.playNoiseBurst(1400, 260, 0.12, 'bandpass', 0.18, true, 0, 1.0);
    this.playTone(520, 190, 0.1, 'sine', 0.14, 0, 8);
  }

  public playComboFinisher(): void {
    if (!this.canTriggerSfx('espadas')) return;
    this.playSwordSlash();
    this.playTone(320, 640, 0.12, 'sawtooth', 0.15, 0, 6);
    this.playTone(520, 880, 0.14, 'triangle', 0.14, 0.04, 5);
  }

  public playSkillCast(slot: 1 | 2 | 3 | 4): void {
    if (slot === 4) {
      this.playExplosion();
      this.playTone(180, 540, 0.28, 'sawtooth', 0.22, 0, 5);
      this.playTone(360, 720, 0.3, 'triangle', 0.2, 0.06, 5);
      this.playTone(540, 1080, 0.34, 'sine', 0.18, 0.12, 4);
      return;
    }
    if (!this.canTriggerSfx('magias')) return;
    const base = slot === 1 ? 340 : slot === 2 ? 420 : 280;
    this.playNoiseBurst(1500, 480, 0.14, 'bandpass', 0.14, true, 0);
    this.playTone(base, base * 1.55, 0.16, 'triangle', 0.16, 0, 7);
    this.playTone(base * 1.25, base * 0.8, 0.14, 'sawtooth', 0.12, 0.05, 7);
  }

  public playBossPhaseShift(): void {
    this.playBossRoar();
    this.playExplosion();
    this.playTone(95, 58, 0.5, 'triangle', 0.26, 0.28, 3);
  }

  public playPortalActivate(): void {
    if (!this.canTriggerSfx('magias')) return;
    this.playNoiseBurst(920, 2200, 0.32, 'bandpass', 0.15, true, 0, 2.0);
    this.playTone(190, 480, 0.32, 'sine', 0.2, 0, 4);
    this.playTone(285, 720, 0.36, 'triangle', 0.18, 0.08, 4);
  }

  public playQuestComplete(): void {
    if (!this.canTriggerSfx('notificacoes', true)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.24, 'triangle', 0.2, idx * 0.075, 2);
    });
  }

  public playRareSpawn(): void {
    if (!this.canTriggerSfx('chefes')) return;
    this.playMonsterGrowl();
    this.playTone(220, 330, 0.2, 'sawtooth', 0.18, 0, 4);
    this.playTone(330, 495, 0.28, 'triangle', 0.2, 0.14, 4);
  }
}

export const audioEngine = new DarkoriaAudioEngine();
