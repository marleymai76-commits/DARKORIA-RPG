import { DragonId, HeroId, MapId } from '../types/game';

export type BgmTrackId =
  | 'menu'
  | 'forest'
  | 'volcano'
  | 'ice'
  | 'cavern'
  | 'ruins'
  | 'boss'
  | 'boss_enraged';

interface BgmThemeSpec {
  bpm: number;
  bassNotes: number[]; // Hz per bar
  arpNotes: number[]; // Hz per 8th step
  padWave: OscillatorType;
  leadWave: OscillatorType;
  filterCutoff: number;
  drumIntensity: number; // 0..1
  /** Acorde do coro por compasso (Hz), só na trilha orquestral do lobby. */
  choirChords?: number[][];
  /** Ostinato de cordas tensas: semitons sobre a raiz do compasso. */
  stringOstinato?: number[];
  /** Passos (colcheias 0-7) dos tambores de guerra. */
  warDrumSteps?: number[];
}

/**
 * Trilha oficial do lobby — composição original do DARKORIA, feita para o
 * jogo (sem sample nem melodia de terceiros): orquestral sombria, coro,
 * cordas tensas em ostinato e tambores de guerra, em loop de 8 compassos.
 * Toca 100% procedural no WebAudio: nenhum arquivo para baixar, leve no
 * celular fraco, e obedece ao botão de som/volume (bgmEnabled/bgmVolume).
 */
export const LOBBY_MUSIC = {
  title: 'O Despertar dos Cinco Dragões',
  original: true,
  layers: ['coro sombrio', 'cordas tensas', 'tambores de guerra', 'metais graves', 'baixo orquestral'],
  bars: 8,
  bpm: 88,
} as const;

const BGM_THEMES: Record<BgmTrackId, BgmThemeSpec> = {
  // Lobby: "O Despertar dos Cinco Dragões" — original, orquestral sombria.
  // Ré menor: Dm · Dm · Bb · A · Gm · Dm · Eb · A (8 compassos em loop).
  menu: {
    bpm: 88,
    bassNotes: [73.42, 73.42, 58.27, 55, 49, 73.42, 77.78, 55],
    arpNotes: [293.66, 349.23, 440, 587.33, 440, 349.23, 329.63, 277.18],
    padWave: 'sawtooth',
    leadWave: 'sawtooth',
    filterCutoff: 1500,
    drumIntensity: 0.85,
    choirChords: [
      [146.83, 174.61, 220], // Dm
      [146.83, 174.61, 261.63], // Dm(add9 de tensão)
      [116.54, 146.83, 174.61], // Bb
      [110, 138.59, 164.81], // A (dominante, puxa de volta)
      [98, 116.54, 146.83], // Gm
      [146.83, 174.61, 220], // Dm
      [77.78, 116.54, 155.56], // Eb
      [110, 138.59, 220], // A
    ],
    stringOstinato: [0, 0, 12, 0, 10, 0, 12, 15, 0, 0, 12, 0, 10, 12, 10, 7],
    warDrumSteps: [0, 3, 6],
  },
  forest: {
    bpm: 92,
    bassNotes: [82.41, 73.42, 65.41, 73.42], // E2, D2, C2, D2
    arpNotes: [329.63, 392, 493.88, 587.33, 493.88, 392, 369.99, 329.63],
    padWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 1150,
    drumIntensity: 0.28,
  },
  volcano: {
    bpm: 112,
    bassNotes: [73.42, 77.78, 73.42, 65.41], // D2, Eb2, D2, C2 (Phrygian)
    arpNotes: [293.66, 311.13, 440, 311.13, 293.66, 440, 466.16, 440],
    padWave: 'sawtooth',
    leadWave: 'sawtooth',
    filterCutoff: 980,
    drumIntensity: 0.72,
  },
  ice: {
    bpm: 84,
    bassNotes: [65.41, 77.78, 87.31, 73.42], // C2, Eb2, F2, D2
    arpNotes: [523.25, 622.25, 783.99, 1046.5, 783.99, 622.25, 587.33, 523.25],
    padWave: 'sine',
    leadWave: 'triangle',
    filterCutoff: 1650,
    drumIntensity: 0.2,
  },
  cavern: {
    bpm: 98,
    bassNotes: [92.5, 82.41, 73.42, 87.31], // F#2, E2, D2, F2
    arpNotes: [185, 220, 277.18, 220, 246.94, 220, 185, 164.81],
    padWave: 'sawtooth',
    leadWave: 'triangle',
    filterCutoff: 780,
    drumIntensity: 0.45,
  },
  ruins: {
    bpm: 96,
    bassNotes: [110, 98, 87.31, 98], // A2, G2, F2, G2
    arpNotes: [440, 523.25, 659.25, 783.99, 659.25, 523.25, 493.88, 440],
    padWave: 'triangle',
    leadWave: 'triangle',
    filterCutoff: 1300,
    drumIntensity: 0.36,
  },
  boss: {
    bpm: 132,
    bassNotes: [69.3, 73.42, 69.3, 82.41], // C#2, D2, C#2, E2
    arpNotes: [277.18, 293.66, 415.3, 440, 415.3, 293.66, 329.63, 277.18],
    padWave: 'sawtooth',
    leadWave: 'sawtooth',
    filterCutoff: 1380,
    drumIntensity: 0.9,
  },
  boss_enraged: {
    bpm: 148,
    bassNotes: [69.3, 73.42, 82.41, 77.78],
    arpNotes: [554.37, 587.33, 659.25, 830.61, 659.25, 587.33, 554.37, 493.88],
    padWave: 'sawtooth',
    leadWave: 'square',
    filterCutoff: 1720,
    drumIntensity: 1.0,
  },
};

export function getBgmTrackForMap(mapId: MapId): BgmTrackId {
  switch (mapId) {
    case 'lost_volcano':
      return 'volcano';
    case 'frozen_valley':
      return 'ice';
    case 'abyssal_cavern':
    case 'deep_dungeon':
      return 'cavern';
    case 'eldoria_ruins':
    case 'celestial_temple':
      return 'ruins';
    case 'cursed_forest':
    case 'shadow_forest':
    case 'ancestral_forest':
    default:
      return 'forest';
  }
}

class DarkoriaAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private sfxVolume = 0.55;
  private bgmEnabled = true;
  private bgmVolume = 0.42;

  // Procedural BGM Scheduler State
  private bgmMasterGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private currentTrack: BgmTrackId | null = null;
  private desiredTrack: BgmTrackId | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private visibilityBound = false;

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
    this.syncBgmGain();
    if (!this.bgmEnabled || this.bgmVolume <= 0.01) {
      this.pauseBgmScheduler();
    } else if (this.desiredTrack && !this.bgmTimer && this.ctx) {
      // Religar pelo botão de som também acorda o contexto suspenso.
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.startBgmScheduler(this.desiredTrack);
    }
  }

  public unlockAudio(): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    if (this.desiredTrack && this.bgmEnabled && this.bgmVolume > 0.01 && !this.bgmTimer) {
      this.startBgmScheduler(this.desiredTrack);
    }
  }

  private ensureContext(allowForBgm = false): AudioContext | null {
    if (!allowForBgm && (!this.sfxEnabled || this.sfxVolume <= 0.01)) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (!this.bgmMasterGain && this.ctx) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.8;

      const gain = this.ctx.createGain();
      gain.gain.value = this.bgmEnabled ? this.bgmVolume * 0.24 : 0.0001;

      filter.connect(gain);
      gain.connect(this.ctx.destination);
      this.bgmFilter = filter;
      this.bgmMasterGain = gain;
    }

    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.pauseBgmScheduler();
        } else if (this.desiredTrack && this.bgmEnabled && this.bgmVolume > 0.01) {
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          this.startBgmScheduler(this.desiredTrack);
        }
      });
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private syncBgmGain(): void {
    if (!this.ctx || !this.bgmMasterGain) return;
    const target = this.bgmEnabled ? Math.max(0.0001, this.bgmVolume * 0.24) : 0.0001;
    this.bgmMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
  }

  public setBgmTrack(track: BgmTrackId | null): void {
    this.desiredTrack = track;
    if (!track) {
      this.currentTrack = null;
      this.pauseBgmScheduler();
      return;
    }
    if (!this.bgmEnabled || this.bgmVolume <= 0.01) {
      this.pauseBgmScheduler();
      return;
    }
    if (this.currentTrack === track && this.bgmTimer !== null) return;

    const ctx = this.ensureContext(true);
    if (!ctx) return;
    this.startBgmScheduler(track);
  }

  public stopBgm(): void {
    this.desiredTrack = null;
    this.currentTrack = null;
    this.pauseBgmScheduler();
  }

  private pauseBgmScheduler(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmScheduler(track: BgmTrackId): void {
    this.pauseBgmScheduler();
    this.currentTrack = track;
    this.bgmStep = 0;

    const spec = BGM_THEMES[track];
    if (this.ctx && this.bgmFilter) {
      this.bgmFilter.frequency.setTargetAtTime(spec.filterCutoff, this.ctx.currentTime, 0.2);
    }
    this.syncBgmGain();

    const stepMs = Math.max(120, Math.round((60 / spec.bpm / 2) * 1000)); // 8th-note grid

    const runStep = () => {
      if (!this.ctx || !this.bgmFilter || !this.bgmEnabled || this.bgmVolume <= 0.01) return;
      if (this.ctx.state !== 'running') return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const now = this.ctx.currentTime;
      const stepDur = stepMs / 1000;
      const stepInBar = this.bgmStep % 8;
      const barIdx = Math.floor(this.bgmStep / 8) % spec.bassNotes.length;
      const bassHz = spec.bassNotes[barIdx];

      // Lobby orquestral: coro + cordas tensas + tambores de guerra.
      if (track === 'menu' && spec.choirChords && spec.stringOstinato && spec.warDrumSteps) {
        const barDur = stepDur * 8;
        if (stepInBar === 0) {
          // Baixo orquestral + metais graves (raiz e quinta, ataque lento)
          this.scheduleBgmVoice(bassHz, barDur * 0.98, 'sawtooth', 0.34, now, 0.35);
          this.scheduleBgmVoice(bassHz * 2, barDur * 0.98, 'sawtooth', 0.16, now, 0.5);
          this.scheduleBgmVoice(bassHz * 3, barDur * 0.9, 'triangle', 0.1, now, 0.6);
          // Coro sombrio: acorde inteiro respirando o compasso
          for (const hz of spec.choirChords[barIdx]) {
            this.scheduleChoirVoice(hz * 2, barDur * 1.02, 0.085, now);
          }
          // Rulo de guerra na virada do loop (último compasso)
          if (barIdx === spec.bassNotes.length - 1) {
            for (let i = 0; i < 6; i += 1) {
              this.scheduleBgmDrum(now + i * stepDur * 0.5, 190 - i * 12, 90, 0.09, 0.1 + i * 0.025);
            }
          }
        }
        // Cordas tensas: ostinato em semicolcheias sobre a raiz
        for (let sub = 0; sub < 2; sub += 1) {
          const semis = spec.stringOstinato[stepInBar * 2 + sub];
          const hz = bassHz * 4 * Math.pow(2, semis / 12);
          this.scheduleBgmVoice(hz, stepDur * 0.52, 'sawtooth', sub === 0 ? 0.055 : 0.04, now + sub * stepDur * 0.5, 0.012);
        }
        // Tambores de guerra
        if (spec.warDrumSteps.includes(stepInBar)) {
          this.scheduleBgmDrum(now, 128, 44, 0.24, stepInBar === 0 ? 0.5 : 0.36);
          this.scheduleBgmDrum(now + 0.012, 260, 130, 0.08, 0.12);
        }
        if (stepInBar === 7) this.scheduleBgmDrum(now, 210, 110, 0.1, 0.14);
        this.bgmStep += 1;
        return;
      }

      // 1. Atmospheric Dark-Fantasy Pad / Bass Drone on downbeat of each bar
      if (stepInBar === 0) {
        this.scheduleBgmVoice(bassHz, stepDur * 7.8, spec.padWave, 0.42, now);
        this.scheduleBgmVoice(bassHz * 1.5, stepDur * 7.6, 'sine', 0.22, now); // Power fifth
      } else if (stepInBar === 4 && spec.drumIntensity >= 0.6) {
        this.scheduleBgmVoice(bassHz * 1.0, stepDur * 3.5, spec.padWave, 0.28, now);
      }

      // 2. Melodic Arpeggio / Motif Voice
      const arpHz = spec.arpNotes[this.bgmStep % spec.arpNotes.length];
      if (spec.drumIntensity >= 0.7 || stepInBar % 2 === 0 || stepInBar === 5) {
        this.scheduleBgmVoice(
          arpHz,
          stepDur * (spec.drumIntensity >= 0.7 ? 0.9 : 1.7),
          spec.leadWave,
          spec.drumIntensity >= 0.7 ? 0.22 : 0.16,
          now
        );
      }

      // 3. War Drum / Cinematic Percussion Pulse
      if (spec.drumIntensity > 0.1) {
        const hitKick =
          stepInBar === 0 ||
          (spec.drumIntensity >= 0.5 && stepInBar === 4) ||
          (spec.drumIntensity >= 0.85 && (stepInBar === 3 || stepInBar === 6));
        if (hitKick) {
          this.scheduleBgmDrum(now, 108, 42, 0.16, 0.45 * spec.drumIntensity);
        } else if (spec.drumIntensity >= 0.7 && stepInBar % 2 === 1) {
          this.scheduleBgmDrum(now, 240, 120, 0.06, 0.16 * spec.drumIntensity);
        }
      }

      this.bgmStep += 1;
    };

    runStep();
    this.bgmTimer = window.setInterval(runStep, stepMs);
  }

  private scheduleBgmVoice(
    freq: number,
    duration: number,
    type: OscillatorType,
    level: number,
    startTime: number,
    attack = 0.08
  ): void {
    if (!this.ctx || !this.bgmFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(38, freq), startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(level, startTime + Math.min(attack, duration * 0.6));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.bgmFilter);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  /** Voz de coro: par desafinado com vibrato e filtro de formante ("ah" escuro). */
  private scheduleChoirVoice(freq: number, duration: number, level: number, startTime: number): void {
    if (!this.ctx || !this.bgmFilter) return;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(level, startTime + Math.min(0.9, duration * 0.35));
    gain.gain.setValueAtTime(level, startTime + Math.max(0.9, duration * 0.7));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = Math.min(1100, Math.max(420, freq * 2.2));
    formant.Q.value = 0.9;
    formant.connect(gain);
    gain.connect(this.bgmFilter);
    for (const detune of [-7, 6]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(detune, startTime);
      const vibrato = this.ctx.createOscillator();
      vibrato.frequency.value = 4.6;
      const vibratoGain = this.ctx.createGain();
      vibratoGain.gain.setValueAtTime(0, startTime);
      vibratoGain.gain.linearRampToValueAtTime(5, startTime + Math.min(1.2, duration * 0.5));
      vibrato.connect(vibratoGain);
      vibratoGain.connect(osc.detune);
      osc.connect(formant);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.05);
      vibrato.start(startTime);
      vibrato.stop(startTime + duration + 0.05);
    }
  }

  private scheduleBgmDrum(
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    level: number
  ): void {
    if (!this.ctx || !this.bgmFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(level, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.bgmFilter);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainScale = 0.2,
    delay = 0
  ): void {
    const ctx = this.ensureContext(false);
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const peak = Math.min(0.45, gainScale * this.sfxVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playUiClick(): void {
    this.unlockAudio();
    this.playTone(540, 380, 0.055, 'triangle', 0.14);
  }

  public playEpicStart(): void {
    this.unlockAudio();
    this.playTone(146.83, 110, 0.34, 'sawtooth', 0.22, 0);
    this.playTone(293.66, 440, 0.28, 'triangle', 0.2, 0.04);
    this.playTone(587.33, 880, 0.36, 'sine', 0.18, 0.1);
  }

  public playAmbientDragonEcho(): void {
    this.unlockAudio();
    this.playTone(175, 92, 0.55, 'sawtooth', 0.16, 0);
    this.playTone(330, 185, 0.42, 'triangle', 0.12, 0.1);
    this.playTone(125, 68, 0.48, 'sine', 0.14, 0.18);
  }

  public playAttack(archetype: string): void {
    switch (archetype) {
      case 'melee_cleave':
        this.playTone(260, 110, 0.11, 'sawtooth', 0.14);
        break;
      case 'ranged_arrow':
        this.playTone(720, 420, 0.08, 'triangle', 0.12);
        break;
      case 'magic_orb':
        this.playTone(460, 680, 0.12, 'sine', 0.13);
        break;
      case 'fast_daggers':
        this.playTone(880, 490, 0.06, 'sawtooth', 0.1);
        break;
      case 'holy_hammer':
        this.playTone(300, 140, 0.14, 'triangle', 0.18);
        break;
      default:
        this.playTone(420, 220, 0.08, 'triangle', 0.12);
    }
  }

  public playHeroSignature(heroId: HeroId, slot: 1 | 2 | 3 | 4): void {
    const isUlt = slot === 4;
    switch (heroId) {
      case 'kael':
        this.playTone(isUlt ? 160 : 230, isUlt ? 70 : 105, isUlt ? 0.34 : 0.18, 'sawtooth', 0.24, 0);
        this.playTone(520, isUlt ? 980 : 680, isUlt ? 0.32 : 0.14, 'triangle', 0.18, 0.04);
        if (isUlt) this.playTone(110, 220, 0.36, 'square', 0.16, 0.1);
        break;
      case 'lunara':
        this.playTone(780, isUlt ? 1320 : 1040, isUlt ? 0.28 : 0.14, 'triangle', 0.2, 0);
        this.playTone(520, 340, 0.12, 'sine', 0.15, 0.05);
        if (isUlt) this.playTone(1046, 1568, 0.34, 'sine', 0.2, 0.1);
        break;
      case 'morvan':
        this.playTone(210, isUlt ? 540 : 420, isUlt ? 0.36 : 0.2, 'sine', 0.22, 0);
        this.playTone(315, 165, isUlt ? 0.38 : 0.18, 'sawtooth', 0.17, 0.06);
        if (isUlt) this.playTone(140, 480, 0.42, 'triangle', 0.22, 0.12);
        break;
      case 'ryker':
        this.playTone(1050, 460, 0.09, 'sawtooth', 0.2, 0);
        this.playTone(1240, 520, 0.09, 'sawtooth', 0.2, 0.06);
        if (isUlt) this.playTone(1480, 320, 0.26, 'sawtooth', 0.24, 0.12);
        break;
      case 'theron':
        this.playTone(392, 587.33, isUlt ? 0.34 : 0.18, 'triangle', 0.22, 0);
        this.playTone(587.33, 880, isUlt ? 0.38 : 0.2, 'sine', 0.2, 0.06);
        if (isUlt) this.playTone(196, 392, 0.42, 'triangle', 0.24, 0.11);
        break;
    }
  }

  public playDragonRoar(dragonId?: DragonId | null): void {
    switch (dragonId) {
      case 'ignar':
        this.playTone(145, 72, 0.38, 'sawtooth', 0.26, 0);
        this.playTone(310, 140, 0.3, 'sawtooth', 0.18, 0.08);
        break;
      case 'glacius':
        this.playTone(620, 980, 0.26, 'sine', 0.2, 0);
        this.playTone(210, 120, 0.32, 'triangle', 0.22, 0.05);
        break;
      case 'noxar':
        this.playTone(130, 58, 0.42, 'sawtooth', 0.24, 0);
        this.playTone(440, 190, 0.28, 'sine', 0.18, 0.06);
        break;
      case 'sylvara':
        this.playTone(293.66, 440, 0.26, 'triangle', 0.2, 0);
        this.playTone(440, 659.25, 0.32, 'sine', 0.18, 0.09);
        break;
      case 'aetherion':
        this.playTone(523.25, 783.99, 0.28, 'triangle', 0.22, 0);
        this.playTone(783.99, 1046.5, 0.36, 'sine', 0.22, 0.08);
        break;
      default:
        this.playTone(180, 90, 0.32, 'sawtooth', 0.22, 0);
        this.playTone(360, 220, 0.24, 'triangle', 0.18, 0.07);
    }
  }

  public playHit(isCrit = false): void {
    if (isCrit) {
      this.playTone(620, 920, 0.09, 'sawtooth', 0.16);
    } else {
      this.playTone(180, 95, 0.06, 'square', 0.09);
    }
  }

  public playPlayerHurt(): void {
    this.playTone(150, 65, 0.16, 'sawtooth', 0.24);
  }

  public playXpPickup(): void {
    this.playTone(640, 960, 0.075, 'sine', 0.11);
  }

  public playCoinPickup(): void {
    this.playTone(880, 1320, 0.09, 'triangle', 0.13);
  }

  public playSpecial(): void {
    this.playTone(220, 660, 0.22, 'sawtooth', 0.22, 0);
    this.playTone(440, 880, 0.26, 'triangle', 0.18, 0.06);
  }

  public playLevelUp(): void {
    this.playTone(440, 440, 0.11, 'triangle', 0.22, 0);
    this.playTone(554.37, 554.37, 0.11, 'triangle', 0.22, 0.09);
    this.playTone(659.25, 880, 0.28, 'triangle', 0.26, 0.18);
  }

  public playBossWarning(): void {
    this.playTone(140, 85, 0.35, 'sawtooth', 0.28, 0);
    this.playTone(130, 75, 0.4, 'sawtooth', 0.28, 0.38);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.24, 'triangle', 0.24, i * 0.11);
    });
  }

  public playDefeat(): void {
    const notes = [330, 293.66, 246.94, 196];
    notes.forEach((n, i) => {
      this.playTone(n, n * 0.96, 0.25, 'sawtooth', 0.2, i * 0.13);
    });
  }

  public playChestOpen(): void {
    this.playTone(392, 587.33, 0.14, 'triangle', 0.22, 0);
    this.playTone(587.33, 880, 0.24, 'triangle', 0.24, 0.12);
  }

  public playClueFound(): void {
    this.playTone(523.25, 659.25, 0.14, 'sine', 0.2, 0);
    this.playTone(659.25, 987.77, 0.24, 'triangle', 0.22, 0.1);
  }

  public playDungeonUnlocked(): void {
    this.playTone(196, 293.66, 0.22, 'sawtooth', 0.2, 0);
    this.playTone(293.66, 440, 0.26, 'triangle', 0.24, 0.14);
    this.playTone(440, 587.33, 0.38, 'sine', 0.24, 0.28);
  }

  public playEggDiscovered(): void {
    const chord = [392, 493.88, 587.33, 783.99, 1046.5];
    chord.forEach((n, i) => {
      this.playTone(n, n * 1.015, 0.3, 'triangle', 0.24, i * 0.09);
    });
  }

  public playIncubatePulse(): void {
    this.playTone(320, 480, 0.14, 'sine', 0.18, 0);
    this.playTone(480, 640, 0.18, 'triangle', 0.16, 0.08);
  }

  public playEggHeartbeat(dragonId?: DragonId | null, progressPct = 50): void {
    this.unlockAudio();
    const intensity = 0.16 + Math.min(1, Math.max(0, progressPct / 100)) * 0.12;
    // Authentic low double-thump ("lub-dub") from inside the ancestral shell
    this.playTone(96, 52, 0.14, 'sine', intensity, 0);
    this.playTone(82, 46, 0.16, 'sine', intensity * 0.85, 0.18);

    // Subtle elemental resonance & inner shell shift when incubation is advancing
    const elementFreq: Record<DragonId, number> = {
      ignar: 240,
      glacius: 720,
      noxar: 185,
      sylvara: 440,
      aetherion: 660,
    };
    const tone = dragonId ? elementFreq[dragonId] : 340;
    this.playTone(tone, tone * 1.18, 0.19, 'triangle', 0.09, 0.24);
    if (progressPct >= 45) {
      // Subtle shell movement / micro-crack sound
      this.playTone(940, 520, 0.06, 'sawtooth', 0.07, 0.32);
    }
  }

  public playEggCrackStage(): void {
    this.unlockAudio();
    this.playTone(860, 410, 0.09, 'sawtooth', 0.14, 0);
    this.playTone(520, 780, 0.18, 'triangle', 0.16, 0.06);
  }

  public playDragonHatch(): void {
    this.playTone(130, 260, 0.32, 'sawtooth', 0.24, 0);
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.32, 'triangle', 0.25, 0.16 + i * 0.085);
    });
  }

  public playBirthRumble(dragonId: DragonId): void {
    this.unlockAudio();
    const baseByDragon: Record<DragonId, number> = {
      ignar: 92,
      glacius: 148,
      noxar: 76,
      sylvara: 118,
      aetherion: 164,
    };
    const base = baseByDragon[dragonId];
    this.playTone(base, base * 1.38, 0.55, 'sawtooth', 0.16, 0);
    this.playTone(base * 2, base * 2.4, 0.42, 'triangle', 0.12, 0.14);
  }

  public playBirthShellShatter(dragonId: DragonId): void {
    this.unlockAudio();
    // High crack cascade + low seismic burst
    this.playTone(1240, 260, 0.18, 'sawtooth', 0.22, 0);
    this.playTone(960, 190, 0.22, 'square', 0.14, 0.05);
    this.playTone(140, 48, 0.48, 'sine', 0.28, 0.02);

    const shimmerFreq: Record<DragonId, number> = {
      ignar: 440,
      glacius: 1046,
      noxar: 311,
      sylvara: 659,
      aetherion: 880,
    };
    const s = shimmerFreq[dragonId];
    this.playTone(s, s * 1.5, 0.44, 'triangle', 0.19, 0.12);
  }

  public playDragonElementalRoar(dragonId: DragonId): void {
    this.unlockAudio();
    switch (dragonId) {
      case 'ignar':
        this.playTone(195, 82, 0.65, 'sawtooth', 0.28, 0);
        this.playTone(390, 164, 0.52, 'sawtooth', 0.18, 0.06);
        this.playTone(120, 60, 0.58, 'triangle', 0.22, 0.14);
        break;
      case 'glacius':
        this.playTone(620, 980, 0.36, 'triangle', 0.2, 0);
        this.playTone(980, 490, 0.52, 'sine', 0.22, 0.12);
        this.playTone(1318, 880, 0.44, 'triangle', 0.15, 0.22);
        break;
      case 'noxar':
        this.playTone(230, 95, 0.68, 'sawtooth', 0.22, 0);
        this.playTone(466, 207, 0.55, 'sine', 0.18, 0.1);
        this.playTone(155, 68, 0.54, 'triangle', 0.2, 0.18);
        break;
      case 'sylvara':
        this.playTone(330, 494, 0.35, 'triangle', 0.2, 0);
        this.playTone(494, 659, 0.42, 'sine', 0.2, 0.12);
        this.playTone(247, 370, 0.48, 'triangle', 0.18, 0.22);
        break;
      case 'aetherion':
        this.playTone(440, 880, 0.42, 'triangle', 0.22, 0);
        this.playTone(659.25, 1318.5, 0.48, 'sine', 0.22, 0.1);
        this.playTone(523.25, 1046.5, 0.55, 'triangle', 0.2, 0.2);
        break;
    }
  }

  public playBirthBondChime(): void {
    this.unlockAudio();
    const chord = [523.25, 659.25, 783.99, 1046.5, 1567.98];
    chord.forEach((n, idx) => {
      this.playTone(n, n * 1.008, 0.46, 'triangle', 0.2, idx * 0.085);
    });
  }

  public playDragonEvolution(): void {
    this.unlockAudio();
    this.playTone(130.81, 261.63, 0.42, 'sawtooth', 0.2, 0);
    const asc = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51];
    asc.forEach((n, idx) => {
      this.playTone(n, n * 1.015, 0.38, 'triangle', 0.22, 0.1 + idx * 0.075);
    });
  }

  public playDragonSkill(): void {
    this.playTone(340, 680, 0.14, 'triangle', 0.15, 0);
    this.playTone(510, 290, 0.18, 'sine', 0.14, 0.07);
  }

  public playDodge(): void {
    this.playTone(520, 190, 0.11, 'sine', 0.16, 0);
    this.playTone(760, 380, 0.08, 'triangle', 0.11, 0.02);
  }

  public playComboFinisher(): void {
    this.playTone(320, 640, 0.12, 'sawtooth', 0.17, 0);
    this.playTone(520, 880, 0.14, 'triangle', 0.16, 0.04);
  }

  public playSkillCast(slot: 1 | 2 | 3 | 4): void {
    if (slot === 4) {
      this.playTone(180, 540, 0.28, 'sawtooth', 0.25, 0);
      this.playTone(360, 720, 0.3, 'triangle', 0.22, 0.06);
      this.playTone(540, 1080, 0.34, 'sine', 0.2, 0.12);
      return;
    }
    const base = slot === 1 ? 340 : slot === 2 ? 420 : 280;
    this.playTone(base, base * 1.55, 0.16, 'triangle', 0.18, 0);
    this.playTone(base * 1.25, base * 0.8, 0.14, 'sawtooth', 0.13, 0.05);
  }

  public playBossPhaseShift(): void {
    this.playTone(135, 72, 0.42, 'sawtooth', 0.3, 0);
    this.playTone(210, 105, 0.38, 'sawtooth', 0.24, 0.16);
    this.playTone(95, 58, 0.5, 'triangle', 0.28, 0.32);
  }

  public playPortalActivate(): void {
    this.playTone(190, 480, 0.32, 'sine', 0.22, 0);
    this.playTone(285, 720, 0.36, 'triangle', 0.2, 0.08);
  }

  public playQuestComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.24, 'triangle', 0.22, idx * 0.075);
    });
  }

  public playRareSpawn(): void {
    this.playTone(220, 330, 0.2, 'sawtooth', 0.2, 0);
    this.playTone(330, 495, 0.28, 'triangle', 0.22, 0.14);
  }
}

export const audioEngine = new DarkoriaAudioEngine();
