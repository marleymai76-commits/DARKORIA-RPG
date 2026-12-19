import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIO_BGM_CATALOG,
  AUDIO_PERFORMANCE_BUDGET_ANDROID,
  AUDIO_SFX_CATALOG,
  BGM_CANONICAL_MAP,
  getBgmTrackForBiome,
  getBgmTrackForMap,
  getBgmTrackForScreen,
  resolveCanonicalBgmId,
} from '../data/audioCatalog';
import { audioEngine } from '../services/audio';
import type { MapId, ScreenId, WorldBiomeId } from '../types/game';

interface MockParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
}

function makeMockParam(initial = 0): MockParam {
  return {
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

class MockAudioNode {
  public connect = vi.fn().mockReturnThis();
  public disconnect = vi.fn();
}

class MockAudioContext {
  public state: 'running' | 'suspended' = 'running';
  public currentTime = 0;
  public sampleRate = 44100;
  public destination = new MockAudioNode();
  public oscCreated = 0;
  public gainNodes: Array<MockAudioNode & { gain: MockParam }> = [];

  public resume = vi.fn(async () => {
    this.state = 'running';
  });

  public createGain() {
    const node = Object.assign(new MockAudioNode(), {
      gain: makeMockParam(1),
    });
    this.gainNodes.push(node);
    return node;
  }

  public createDynamicsCompressor() {
    return Object.assign(new MockAudioNode(), {
      threshold: makeMockParam(-14),
      knee: makeMockParam(18),
      ratio: makeMockParam(4),
      attack: makeMockParam(0.008),
      release: makeMockParam(0.16),
    });
  }

  public createOscillator() {
    this.oscCreated += 1;
    return Object.assign(new MockAudioNode(), {
      type: 'sine' as OscillatorType,
      frequency: makeMockParam(440),
      detune: makeMockParam(0),
      start: vi.fn(),
      stop: vi.fn(),
    });
  }

  public createBiquadFilter() {
    return Object.assign(new MockAudioNode(), {
      type: 'lowpass' as BiquadFilterType,
      frequency: makeMockParam(1000),
      Q: makeMockParam(1),
      gain: makeMockParam(0),
    });
  }

  public createBuffer(_channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length);
    return {
      length,
      sampleRate,
      numberOfChannels: 1,
      duration: length / sampleRate,
      getChannelData: () => data,
    };
  }

  public createBufferSource() {
    return Object.assign(new MockAudioNode(), {
      buffer: null as unknown,
      loop: false,
      playbackRate: makeMockParam(1),
      start: vi.fn(),
      stop: vi.fn(),
    });
  }
}

describe('DARKORIA — Sistema de Áudio Reformulado (16 Trilhas + 21 Categorias SFX)', () => {
  it('cataloga exatamente 16 trilhas BGM distintas e 21 categorias de SFX com transparência sobre arquivos de estúdio', () => {
    expect(AUDIO_BGM_CATALOG.length).toBe(16);
    expect(new Set(AUDIO_BGM_CATALOG.map((t) => t.id)).size).toBe(16);
    expect(AUDIO_BGM_CATALOG.every((t) => t.hasStudioAsset === false)).toBe(true);
    expect(AUDIO_BGM_CATALOG.every((t) => t.studioFilePath.startsWith('public/audio/bgm/'))).toBe(true);

    expect(AUDIO_SFX_CATALOG.length).toBe(21);
    expect(new Set(AUDIO_SFX_CATALOG.map((s) => s.id)).size).toBe(21);
    expect(AUDIO_SFX_CATALOG.every((s) => s.hasStudioAsset === false)).toBe(true);
    expect(AUDIO_PERFORMANCE_BUDGET_ANDROID.maxSimultaneousSfxVoices).toBe(12);
    expect(AUDIO_PERFORMANCE_BUDGET_ANDROID.maxBgmBuses).toBe(2);

    // Victory e Defeat não devem ficar em loop infinito
    const victory = AUDIO_BGM_CATALOG.find((t) => t.id === 'victory');
    const defeat = AUDIO_BGM_CATALOG.find((t) => t.id === 'defeat');
    expect(victory?.loop).toBe(false);
    expect(defeat?.loop).toBe(false);
  });

  it('resolve aliases legados e mapeia telas, biomas e mapas para IDs canônicos válidos', () => {
    const validIds = new Set<string>(AUDIO_BGM_CATALOG.map((t) => t.id));
    expect(resolveCanonicalBgmId('menu')).toBe('title');
    expect(resolveCanonicalBgmId('cavern')).toBe('shadow');
    expect(resolveCanonicalBgmId('ruins')).toBe('open_world');
    expect(resolveCanonicalBgmId('boss_enraged')).toBe('boss_legendary');

    for (const mapped of Object.values(BGM_CANONICAL_MAP)) {
      expect(validIds.has(mapped)).toBe(true);
    }

    const screens: ScreenId[] = [
      'splash',
      'menu',
      'characters',
      'dragons',
      'inventory',
      'shop',
      'battle_pass',
      'result',
    ];
    for (const scr of screens) {
      expect(validIds.has(getBgmTrackForScreen(scr))).toBe(true);
    }
    expect(getBgmTrackForScreen('splash')).toBe('title');
    expect(getBgmTrackForScreen('characters')).toBe('character_select');
    expect(getBgmTrackForScreen('dragons')).toBe('dragon_sanctuary');
    expect(getBgmTrackForScreen('inventory')).toBe('menus');
    expect(getBgmTrackForScreen('result', true)).toBe('victory');
    expect(getBgmTrackForScreen('result', false)).toBe('defeat');

    const biomes: WorldBiomeId[] = [
      'bastilha_hub',
      'cursed_forest',
      'noxar_swamp',
      'ancient_ruins',
      'aetherion_sanctuary',
      'ignar_volcanic',
      'glacius_peaks',
    ];
    for (const biome of biomes) {
      expect(validIds.has(getBgmTrackForBiome(biome))).toBe(true);
    }
    expect(getBgmTrackForBiome('cursed_forest')).toBe('forest');
    expect(getBgmTrackForBiome('glacius_peaks')).toBe('ice');
    expect(getBgmTrackForBiome('ignar_volcanic')).toBe('volcano');
    expect(getBgmTrackForBiome('noxar_swamp')).toBe('shadow');
    expect(getBgmTrackForBiome('aetherion_sanctuary')).toBe('dragon_sanctuary');

    const maps: MapId[] = [
      'cursed_forest',
      'abyssal_cavern',
      'eldoria_ruins',
      'deep_dungeon',
      'lost_volcano',
      'frozen_valley',
      'shadow_forest',
      'celestial_temple',
      'ancestral_forest',
    ];
    for (const mapId of maps) {
      expect(validIds.has(getBgmTrackForMap(mapId))).toBe(true);
    }
    expect(getBgmTrackForMap('frozen_valley')).toBe('ice');
    expect(getBgmTrackForMap('lost_volcano')).toBe('volcano');
    expect(getBgmTrackForMap('shadow_forest')).toBe('shadow');
    expect(getBgmTrackForMap('celestial_temple')).toBe('dragon_sanctuary');
  });

  it('funciona em ambiente headless sem AudioContext sem lançar erros', () => {
    expect(() => {
      audioEngine.configure(true, 0.8, true, 0.6);
      audioEngine.setBgmTrack('title');
      audioEngine.playSwordSlash();
      audioEngine.playBossRoar();
      audioEngine.stopBgm();
    }).not.toThrow();
  });

  describe('com WebAudio mockado (crossfade, pilha temporária, mute e limite de vozes)', () => {
    let mockCtx: MockAudioContext;

    beforeEach(() => {
      vi.useFakeTimers();
      mockCtx = new MockAudioContext();
      const origWindow = (globalThis as unknown as { window?: Record<string, unknown> }).window;
      const winObj: Record<string, unknown> = origWindow ?? {};
      winObj.AudioContext = function () {
        return mockCtx;
      };
      winObj.setTimeout = (...args: Parameters<typeof setTimeout>) => setTimeout(...args);
      winObj.clearTimeout = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
      winObj.setInterval = (...args: Parameters<typeof setInterval>) => setInterval(...args);
      winObj.clearInterval = (id: ReturnType<typeof setInterval>) => clearInterval(id);
      (globalThis as unknown as { window: Record<string, unknown> }).window = winObj;

      // Reset engine internals cleanly for deterministic test runs
      audioEngine.setMuted(false);
      audioEngine.configure(true, 0.85, true, 0.65);
      audioEngine.stopBgm(0.05);
      (audioEngine as unknown as { ctx: AudioContext | null; masterGain: GainNode | null }).ctx = null;
      (audioEngine as unknown as { masterGain: GainNode | null }).masterGain = null;
      (audioEngine as unknown as { whiteNoiseBuffer: AudioBuffer | null }).whiteNoiseBuffer = null;
      (audioEngine as unknown as { pinkNoiseBuffer: AudioBuffer | null }).pinkNoiseBuffer = null;
      (audioEngine as unknown as { activeBus: unknown }).activeBus = null;
      (audioEngine as unknown as { fadingBuses: Set<unknown> }).fadingBuses.clear();
      (audioEngine as unknown as { temporaryTrackStack: string[] }).temporaryTrackStack = [];
      (audioEngine as unknown as { activeSfxVoices: number }).activeSfxVoices = 0;
      (audioEngine as unknown as { lastSfxAt: Map<string, number> }).lastSfxAt.clear();
    });

    afterEach(() => {
      audioEngine.stopBgm(0.05);
      vi.useRealTimers();
    });

    it('faz crossfade suave entre músicas e limpa o bus anterior sem sobreposição presa', () => {
      audioEngine.setRegionTrack('forest');
      expect(audioEngine.getCurrentTrack()).toBe('forest');
      expect(audioEngine.getDesiredTrack()).toBe('forest');

      audioEngine.setBgmTrack('boss', 0.4);
      expect(audioEngine.getCurrentTrack()).toBe('boss');
      const fadingCountAfterSwitch = (audioEngine as unknown as { fadingBuses: Set<unknown> })
        .fadingBuses.size;
      expect(fadingCountAfterSwitch).toBe(1);

      vi.advanceTimersByTime(600);
      expect(
        (audioEngine as unknown as { fadingBuses: Set<unknown> }).fadingBuses.size
      ).toBe(0);

      audioEngine.stopBgm(0.2);
      expect(audioEngine.getCurrentTrack()).toBeNull();
      expect(audioEngine.getDesiredTrack()).toBeNull();
      vi.advanceTimersByTime(400);
      expect(
        (audioEngine as unknown as { fadingBuses: Set<unknown> }).fadingBuses.size
      ).toBe(0);
    });

    it('restaura corretamente pilhas aninhadas (santuário -> incubação -> evolução -> incubação -> santuário)', () => {
      audioEngine.setRegionTrack('dragon_sanctuary');
      expect(audioEngine.getCurrentTrack()).toBe('dragon_sanctuary');

      audioEngine.pushTemporaryTrack('incubation', 0.3);
      expect(audioEngine.getCurrentTrack()).toBe('incubation');

      audioEngine.pushTemporaryTrack('dragon_evolution', 0.3);
      expect(audioEngine.getCurrentTrack()).toBe('dragon_evolution');

      audioEngine.popTemporaryTrack(0.3);
      expect(audioEngine.getCurrentTrack()).toBe('incubation');

      audioEngine.popTemporaryTrack(0.3);
      expect(audioEngine.getCurrentTrack()).toBe('dragon_sanctuary');
    });

    it('respeita setMuted(true/false) e retoma a faixa desejada ao desmutar', () => {
      audioEngine.setRegionTrack('volcano');
      expect(audioEngine.getCurrentTrack()).toBe('volcano');

      audioEngine.setMuted(true);
      expect(audioEngine.isMuted()).toBe(true);
      expect(audioEngine.getDesiredTrack()).toBe('volcano');

      audioEngine.setMuted(false);
      expect(audioEngine.isMuted()).toBe(false);
      expect(audioEngine.getCurrentTrack()).toBe('volcano');
    });

    it('respeita o teto de vozes simultâneas de SFX para otimização no Android (máx. 12)', () => {
      audioEngine.unlockAudio();
      // Força múltiplas categorias distintas em sequência instantânea
      const foleyCalls = [
        () => audioEngine.playSwordSlash(),
        () => audioEngine.playAxeSwing(),
        () => audioEngine.playHit(true),
        () => audioEngine.playShieldBlock(),
        () => audioEngine.playArmorClink(),
        () => audioEngine.playFootstep(true),
        () => audioEngine.playDodge(),
        () => audioEngine.playFireSpell(),
        () => audioEngine.playIceSpell(),
        () => audioEngine.playExplosion(),
        () => audioEngine.playWingFlap(),
        () => audioEngine.playMonsterGrowl(),
        () => audioEngine.playBossRoar(),
        () => audioEngine.playChestOpen(),
        () => audioEngine.playNotification(),
        () => audioEngine.playUiClick(),
      ];

      for (const fn of foleyCalls) {
        fn();
        expect(audioEngine.getActiveSfxVoices()).toBeLessThanOrEqual(
          AUDIO_PERFORMANCE_BUDGET_ANDROID.maxSimultaneousSfxVoices
        );
      }

      vi.advanceTimersByTime(2500);
      expect(audioEngine.getActiveSfxVoices()).toBe(0);
    });
  });
});
